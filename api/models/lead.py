from pydantic import BaseModel, Field, BeforeValidator
from typing import Annotated, Optional
from datetime import datetime

# Custom type to map MongoDB's ObjectId to a string representation
PyObjectId = Annotated[str, BeforeValidator(str)]


class LeadCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200, description="Name of the lead")
    phone_number: str = Field(..., min_length=4, max_length=20, description="Phone number of the lead")


class LeadResponse(BaseModel):
    id: PyObjectId = Field(alias="_id", description="The database primary key")
    name: str
    phone_number: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    budget: Optional[str] = None
    timeline: Optional[str] = None
    call_summary: Optional[str] = None
    duration: Optional[int] = None
    credits_used: Optional[int] = None
    conversation_id: Optional[str] = None
    called: Optional[str] = Field(default="", description="Call-back status set by the user (e.g. 'Called', 'No Answer', 'Follow Up')")

    model_config = {
        "populate_by_name": True,
    }


class LeadBudgetUpdate(BaseModel):
    phone_number: str = Field(..., min_length=4, max_length=20, description="Phone number of the lead")
    budget: str = Field(..., description="Budget amount for the lead")


class LeadTimelineUpdate(BaseModel):
    phone_number: str = Field(..., min_length=4, max_length=20, description="Phone number of the lead")
    timeline: str = Field(..., min_length=1, description="Timeline value for the lead (e.g. '3 months', 'immediate')")
class LeadCalledUpdate(BaseModel):
    phone_number: str = Field(..., min_length=4, max_length=20, description="Phone number of the lead")
    called: str = Field(
        ...,
        max_length=50,
        description="Call-back status (e.g. 'Called', 'No Answer', 'Follow Up', or empty string to clear)",
    )
