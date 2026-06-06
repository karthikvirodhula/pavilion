import logging
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from database import get_database
from models.lead import LeadResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


class TimePeriod(str, Enum):
    last_24h = "last_24h"
    last_week = "last_week"
    custom = "custom"


@router.get(
    "/leads",
    response_description="Fetch leads ordered by most recently modified",
    response_model=list[LeadResponse],
    status_code=status.HTTP_200_OK,
)
async def get_leads(
    period: TimePeriod = Query(
        TimePeriod.last_24h,
        description="Time period filter: last_24h, last_week, or custom",
    ),
    from_date: Optional[datetime] = Query(
        None,
        description=(
            "Start date for 'custom' period (ISO 8601, e.g. 2026-06-01T00:00:00Z). "
            "Required when period=custom."
        ),
    ),
    to_date: Optional[datetime] = Query(
        None,
        description=(
            "End date for 'custom' period (ISO 8601). "
            "Defaults to now if not provided."
        ),
    ),
    skip: int = Query(0, ge=0, description="Number of records to skip (for pagination)"),
    limit: int = Query(50, ge=1, le=200, description="Max records to return"),
    db=Depends(get_database),
):
    """
    Fetch leads sorted by `updated_at` in descending order (most-recent first).

    **Presets**
    - `last_24h` – leads modified in the last 24 hours
    - `last_week` – leads modified in the last 7 days

    **Custom range**
    - Set `period=custom` and supply `from_date` (and optionally `to_date`).
    """
    now = datetime.now(timezone.utc)

    if period == TimePeriod.last_24h:
        start = now - timedelta(hours=24)
        end = now
    elif period == TimePeriod.last_week:
        start = now - timedelta(weeks=1)
        end = now
    elif period == TimePeriod.custom:
        if from_date is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="'from_date' is required when period is 'custom'.",
            )
        start = from_date
        end = to_date if to_date is not None else now

    date_filter = {
        "updated_at": {
            "$gte": start,
            "$lte": end,
        }
    }

    cursor = (
        db["leads"]
        .find(date_filter)
        .sort("updated_at", -1)   # newest first
        .skip(skip)
        .limit(limit)
    )

    leads = await cursor.to_list(length=limit)

    logger.info(
        f"Dashboard query: period={period.value}, "
        f"range=[{start.isoformat()} → {end.isoformat()}], "
        f"returned={len(leads)}"
    )

    return leads
