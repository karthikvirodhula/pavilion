from datetime import datetime
from typing import TypedDict, Optional
from bson import ObjectId

class LeadDoc(TypedDict, total=False):
    _id: ObjectId
    name: str
    phone_number: str
    created_at: datetime
    updated_at: datetime
    budget: Optional[str]
    timeline: Optional[str]
    call_summary: Optional[str]
    duration: Optional[int]
    credits_used: Optional[int]
    conversation_id: Optional[str]
    called: Optional[str]



