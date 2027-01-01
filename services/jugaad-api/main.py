from __future__ import annotations

import hmac
import logging
import os
import re
import threading
import time
from datetime import date, datetime, timezone
from typing import Any, Callable

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from requests import Session
import jugaad_data.nse.live as nse_live
from jugaad_data.nse import NSELive

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("jugaad-api")

class _TimeoutSession(Session):
    def request(self, method: str, url: str, **kwargs: Any) -> Any:
        kwargs.setdefault("timeout", 10)
        return super().request(method, url, **kwargs)


# NSELive omits timeouts on Session.get; retain its cookie/session flow with bounded requests.
nse_live.Session = _TimeoutSession

app = FastAPI(title="Jugaad NSE Market Data", docs_url=None, redoc_url=None, openapi_url=None)

_INDEXES = {
    "NIFTY50": ("NIFTY", "NIFTY 50"),
    "BANKNIFTY": ("BANKNIFTY", "BANK NIFTY"),
    "FINNIFTY": ("FINNIFTY", "NIFTY FINANCIAL SERVICES"),
}

_lock = threading.RLock()
_nse: NSELive | None = None
_cache: dict[str, tuple[float, Any]] = {}


def _authorized(request: Request) -> None:
    expected = os.getenv("JUGAAD_SERVICE_TOKEN", "").strip()
    if len(expected) < 32:
        raise HTTPException(status_code=503, detail="Market data service is not configured.")

    authorization = request.headers.get("authorization", "")
    scheme, separator, supplied = authorization.partition(" ")
    matches = separator and scheme.lower() == "bearer" and hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8"))
    if not matches:
        raise HTTPException(status_code=401, detail="Unauthorized.")


def _client() -> NSELive:
    global _nse
    if _nse is None:
        _nse = NSELive()
    return _nse


def _cached(key: str, ttl_seconds: int, operation: Callable[[NSELive], Any]) -> Any:
    with _lock:
        cached = _cache.get(key)
        now = time.monotonic()
        if cached and cached[0] > now:
            return cached[1]

        expired = [cache_key for cache_key, (expires_at, _) in _cache.items() if expires_at <= now]
        for cache_key in expired:
            _cache.pop(cache_key, None)
        if len(_cache) >= 128:
            _cache.pop(next(iter(_cache)))

        result = operation(_client())
        _cache[key] = (now + ttl_seconds, result)
        return result


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if parsed == parsed and parsed not in (float("inf"), float("-inf")) else None


def _first(record: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        value = record.get(key)
        if value is not None and value != "":
            return value
    return None


def _items(value: Any) -> list[dict[str, Any]]:
    if isinstance(value, dict):
        value = value.get("data", value.get("value", []))
    if not isinstance(value, list):
        return []

    items: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        symbol = _first(item, "symbol", "symbolName", "underlying", "security", "name")
        if not isinstance(symbol, str) or not symbol.strip():
            continue
        items.append({
            "symbol": symbol.strip(),
            "lastPrice": _number(_first(item, "ltp", "lastPrice", "last_price", "closePrice", "close")),
            "change": _number(_first(item, "netPrice", "change", "netChange", "changeInPrice")),
            "percentChange": _number(_first(item, "pChange", "percentChange", "percent_change")),
            "volume": _number(_first(item, "tradedVolume", "volume", "quantityTraded", "totalTradedVolume")),
            "value": _number(_first(item, "turnover", "value", "turnoverInLakhs", "totalTradedValue")),
        })
    return items


def _as_date(value: Any) -> date | None:
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if not isinstance(value, str):
        return None
    for pattern in ("%d-%b-%Y", "%Y-%m-%d", "%d-%B-%Y"):
        try:
            return datetime.strptime(value, pattern).date()
        except ValueError:
            continue
    return None


def _expiry_values(value: Any) -> list[tuple[str, str]]:
    if not isinstance(value, list):
        return []
    values: dict[str, str] = {}
    for item in value:
        parsed = _as_date(item)
        if parsed is not None:
            values[parsed.isoformat()] = str(item)
    return sorted(values.items())


def _option_side(value: Any) -> dict[str, float | None] | None:
    if not isinstance(value, dict):
        return None
    oi = _number(_first(value, "openInterest", "open_interest", "oi"))
    return {
        "ltp": _number(_first(value, "lastPrice", "last_price", "ltp")),
        "oi": oi,
        "oiChange": _number(_first(value, "changeinOpenInterest", "changeInOpenInterest", "oiChange")),
        "iv": _number(_first(value, "impliedVolatility", "implied_volatility", "iv")),
        "delta": None,
        "bid": _number(_first(value, "bidprice", "bidPrice", "bid_price")),
        "ask": _number(_first(value, "askPrice", "askprice", "ask_price")),
        "volume": _number(_first(value, "totalTradedVolume", "total_traded_volume", "volume")),
    }


def _directional_signal(spot: float, pcr: float | None, max_pain: float | None) -> dict[str, str]:
    if pcr is not None and max_pain is not None and pcr >= 1.15 and spot > max_pain:
        level = f"{max_pain:,.0f}"
        return {
            "bias": "Conditional CE bias",
            "explanation": f"Put/call open-interest ratio is {pcr:.2f} and spot is above estimated max pain ({level}). This simple filter is directional context only; OI does not identify who initiated positions.",
            "trigger": f"Look for underlying strength to hold above {level} before considering any option setup.",
            "invalidation": f"A sustained move back below {level} weakens this bias.",
        }
    if pcr is not None and max_pain is not None and pcr <= 0.85 and spot < max_pain:
        level = f"{max_pain:,.0f}"
        return {
            "bias": "Conditional PE bias",
            "explanation": f"Put/call open-interest ratio is {pcr:.2f} and spot is below estimated max pain ({level}). This simple filter is directional context only; OI does not identify who initiated positions.",
            "trigger": f"Look for underlying weakness to remain below {level} before considering any option setup.",
            "invalidation": f"A sustained move back above {level} weakens this bias.",
        }
    reason = (
        "Open-interest coverage is incomplete, so this chain does not support a directional options bias."
        if pcr is None or max_pain is None
        else f"The open-interest ratio ({pcr:.2f}) and spot relative to estimated max pain ({max_pain:,.0f}) do not meet the directional filter."
    )
    return {
        "bias": "No clear setup",
        "explanation": reason,
        "trigger": "Wait for the underlying and option-chain evidence to align; this filter does not currently define a setup.",
        "invalidation": "No directional level is assigned while the filter remains mixed.",
    }


def _build_option_chain(raw: Any, symbol: str, label: str, available: list[tuple[str, str]], requested_expiry: str | None) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("NSE returned an unreadable option chain.")

    records = raw.get("records") if isinstance(raw.get("records"), dict) else {}
    raw_rows = records.get("data")
    if not isinstance(raw_rows, list) and isinstance(raw.get("filtered"), dict):
        raw_rows = raw["filtered"].get("data")
    if not isinstance(raw_rows, list):
        raise ValueError("NSE returned an unreadable option chain.")

    rows: list[dict[str, Any]] = []
    for item in raw_rows:
        if not isinstance(item, dict):
            continue
        strike = _number(item.get("strikePrice"))
        if strike is None or strike <= 0:
            continue
        rows.append({
            "strike": strike,
            "call": _option_side(item.get("CE")),
            "put": _option_side(item.get("PE")),
        })
    rows.sort(key=lambda row: row["strike"])

    spot = _number(records.get("underlyingValue"))
    if spot is None:
        spot = next((_number(item.get("underlyingValue")) for item in raw_rows if isinstance(item, dict) and _number(item.get("underlyingValue")) is not None), None)
    if not rows or spot is None or spot <= 0:
        raise ValueError("NSE did not return usable option-chain rows.")

    total_call_oi = sum(row["call"]["oi"] or 0 for row in rows if row["call"])
    total_put_oi = sum(row["put"]["oi"] or 0 for row in rows if row["put"])
    pcr = total_put_oi / total_call_oi if total_call_oi > 0 else None

    pain_candidates: list[tuple[float, float]] = []
    for candidate in rows:
        payout = sum(
            (row["call"]["oi"] or 0) * max(0, candidate["strike"] - row["strike"])
            + (row["put"]["oi"] or 0) * max(0, row["strike"] - candidate["strike"])
            for row in rows
        )
        pain_candidates.append((payout, candidate["strike"]))
    max_pain = min(pain_candidates)[1] if pain_candidates else None

    def oi_wall(side: str) -> float | None:
        populated = [row for row in rows if row[side] and row[side]["oi"] is not None and row[side]["oi"] > 0]
        return max(populated, key=lambda row: row[side]["oi"])["strike"] if populated else None

    def oi_change(side: str) -> float | None:
        values = [row[side]["oiChange"] for row in rows if row[side] and row[side]["oiChange"] is not None]
        return sum(values) if values else None

    active_expiry = requested_expiry or (available[0][0] if available else None)
    if active_expiry is None:
        raise ValueError("NSE has no active option expiries for this index.")

    return {
        "symbol": symbol,
        "label": label,
        "expiry": active_expiry,
        "availableExpiries": [iso for iso, _ in available],
        "spot": spot,
        "putCallRatio": pcr,
        "totalCallOi": total_call_oi,
        "totalPutOi": total_put_oi,
        "callOiChange": oi_change("call"),
        "putOiChange": oi_change("put"),
        "callOiWall": oi_wall("call"),
        "putOiWall": oi_wall("put"),
        "maxPain": max_pain,
        "atmStrike": min(rows, key=lambda row: abs(row["strike"] - spot))["strike"],
        "rows": rows,
        "signal": _directional_signal(spot, pcr, max_pain),
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
    }


def _get_option_chain(client: NSELive, symbol: str, expiry: str | None) -> dict[str, Any]:
    index_symbol, label = _INDEXES[symbol]
    contract_info = client.option_chain_contract_info(index_symbol)
    available = _expiry_values(contract_info.get("expiryDates") if isinstance(contract_info, dict) else None)
    if not available:
        raise ValueError("NSE did not return active option expiries.")

    expiry_raw: str | None = None
    if expiry:
        matches = {iso: raw for iso, raw in available}
        if expiry not in matches:
            raise HTTPException(status_code=400, detail="Choose an active expiry from the available list.")
        expiry_raw = matches[expiry]

    response = client.index_option_chain(index_symbol, expiry=expiry_raw)
    return _build_option_chain(response, symbol, label, available, expiry or (available[0][0] if available else None))


@app.get("/healthz")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/options", dependencies=[Depends(_authorized)])
def option_chain(
    symbol: str = Query(..., pattern="^(NIFTY50|BANKNIFTY|FINNIFTY)$"),
    expiry: str | None = Query(default=None, pattern="^\\d{4}-\\d{2}-\\d{2}$"),
) -> dict[str, Any]:
    key = f"options:{symbol}:{expiry or 'nearest'}"
    try:
        return _cached(key, 15, lambda client: _get_option_chain(client, symbol, expiry))
    except HTTPException:
        raise
    except Exception as error:
        logger.warning("Option chain request failed (%s).", type(error).__name__)
        raise HTTPException(status_code=502, detail="NSE option-chain data is temporarily unavailable.") from error


@app.get("/v1/screening", dependencies=[Depends(_authorized)])
def screening_data() -> dict[str, Any]:
    try:
        raw = _cached("screening:top-stocks", 30, lambda client: client.top_stocks())
        if not isinstance(raw, dict):
            raise ValueError("NSE returned an unreadable screening response.")
        return {
            "gainers": _items(raw.get("topGainers")),
            "losers": _items(raw.get("topLoosers", raw.get("topLosers"))),
            "mostActiveValue": _items(raw.get("mostActiveValue")),
            "mostActiveVolume": _items(raw.get("mostActiveVolume")),
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as error:
        logger.warning("Screening request failed (%s).", type(error).__name__)
        raise HTTPException(status_code=502, detail="NSE screening data is temporarily unavailable.") from error


@app.get("/v1/quote", dependencies=[Depends(_authorized)])
def stock_quote(symbol: str = Query(..., min_length=1, max_length=25)) -> dict[str, Any]:
    normalized_symbol = symbol.strip().upper()
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9&.-]{0,24}", normalized_symbol):
        raise HTTPException(status_code=400, detail="Enter a valid NSE equity symbol.")

    def fetch_quote(client: NSELive) -> dict[str, Any]:
        raw = client.stock_quote(normalized_symbol)
        if not isinstance(raw, dict) or not isinstance(raw.get("priceInfo"), dict):
            raise ValueError("NSE returned an unreadable stock quote.")

        price_info = raw["priceInfo"]
        info = raw.get("info") if isinstance(raw.get("info"), dict) else {}
        metadata = raw.get("metadata") if isinstance(raw.get("metadata"), dict) else {}
        day_range = price_info.get("intraDayHighLow") if isinstance(price_info.get("intraDayHighLow"), dict) else {}
        week_range = price_info.get("weekHighLow") if isinstance(price_info.get("weekHighLow"), dict) else {}
        trade_data: dict[str, Any] = {}
        try:
            trade_response = client.trade_info(normalized_symbol)
            trade_data = trade_response if isinstance(trade_response, dict) else {}
        except Exception as error:
            logger.info("Optional trade details unavailable for %s (%s).", normalized_symbol, type(error).__name__)

        trade_info = trade_data.get("tradeInfo") if isinstance(trade_data.get("tradeInfo"), dict) else trade_data
        security_dp = trade_data.get("securityWiseDP") if isinstance(trade_data.get("securityWiseDP"), dict) else {}
        last_price = _number(_first(price_info, "lastPrice", "last_price"))
        if last_price is None or last_price <= 0:
            raise ValueError("NSE did not return a usable last price.")
        company_name = _first(info, "companyName", "company_name")

        return {
            "symbol": str(_first(info, "symbol") or _first(metadata, "symbol") or normalized_symbol).strip().upper(),
            "companyName": company_name if isinstance(company_name, str) else None,
            "lastPrice": last_price,
            "change": _number(_first(price_info, "change", "netPrice")),
            "percentChange": _number(_first(price_info, "pChange", "percentChange")),
            "open": _number(_first(price_info, "open", "openPrice")),
            "high": _number(_first(day_range, "max", "high")),
            "low": _number(_first(day_range, "min", "low")),
            "previousClose": _number(_first(price_info, "previousClose", "close")),
            "vwap": _number(_first(price_info, "vwap")),
            "volume": _number(_first(trade_info, "totalTradedVolume", "quantityTraded") or _first(security_dp, "quantityTraded")),
            "value": _number(_first(trade_info, "totalTradedValue", "totalTradedValueInLakhs")),
            "weekHigh": _number(_first(week_range, "max", "high")),
            "weekLow": _number(_first(week_range, "min", "low")),
            "fetchedAt": datetime.now(timezone.utc).isoformat(),
        }

    try:
        return _cached(f"quote:{normalized_symbol}", 15, fetch_quote)
    except HTTPException:
        raise
    except Exception as error:
        logger.warning("Quote request failed for %s (%s).", normalized_symbol, type(error).__name__)
        raise HTTPException(status_code=502, detail="NSE quote data is temporarily unavailable.") from error
