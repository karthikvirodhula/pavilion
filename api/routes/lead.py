from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from database import get_database
from models.lead import LeadCreate, LeadResponse, LeadBudgetUpdate, LeadTimelineUpdate, LeadCalledUpdate
from schemas.lead import LeadDoc

router = APIRouter(prefix="/leads", tags=["Leads"])


@router.post(
    "/",
    response_description="Create a new lead",
    response_model=LeadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_lead(lead: LeadCreate, db=Depends(get_database)):
    lead_dict = lead.model_dump()
    now = datetime.now(timezone.utc)
    lead_dict["created_at"] = now
    lead_dict["updated_at"] = now
    lead_dict["called"] = ""

    result = await db["leads"].insert_one(lead_dict)
    created_lead: LeadDoc = await db["leads"].find_one({"_id": result.inserted_id})
    return created_lead



@router.put(
    "/budget",
    response_description="Update lead budget by phone number",
    response_model=LeadResponse,
)
async def update_lead_budget(data: LeadBudgetUpdate, db=Depends(get_database)):
    result = await db["leads"].update_one(
        {"phone_number": data.phone_number},
        {"$set": {
            "budget": data.budget,
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with phone number '{data.phone_number}' not found"
        )
        
    updated_lead: LeadDoc = await db["leads"].find_one({"phone_number": data.phone_number})
    return updated_lead


@router.put(
    "/timeline",
    response_description="Update lead timeline by phone number",
    response_model=LeadResponse,
)
async def update_lead_timeline(data: LeadTimelineUpdate, db=Depends(get_database)):
    result = await db["leads"].update_one(
        {"phone_number": data.phone_number},
        {"$set": {
            "timeline": data.timeline,
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with phone number '{data.phone_number}' not found"
        )
        
    updated_lead: LeadDoc = await db["leads"].find_one({"phone_number": data.phone_number})
    return updated_lead


@router.put(
    "/called",
    response_description="Update lead called status by phone number",
    response_model=LeadResponse,
)
async def update_lead_called(data: LeadCalledUpdate, db=Depends(get_database)):
    result = await db["leads"].update_one(
        {"phone_number": data.phone_number},
        {"$set": {
            "called": data.called,
            "updated_at": datetime.now(timezone.utc)
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with phone number '{data.phone_number}' not found"
        )
        
    updated_lead: LeadDoc = await db["leads"].find_one({"phone_number": data.phone_number})
    return updated_lead
