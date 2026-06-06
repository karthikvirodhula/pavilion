import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse

from database import get_database

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhook", tags=["Webhook"])


@router.post("/", status_code=status.HTTP_200_OK)
async def receive_webhook(request: Request, db=Depends(get_database)):
    try:
        event = await request.json()
    except Exception as e:
        logger.error(f"Failed to parse JSON body: {e}")
        return JSONResponse(
            content={"error": "Invalid JSON payload"},
            status_code=status.HTTP_400_BAD_REQUEST
        )

    # Process post_call_transcription events
    if event.get("type") == "post_call_transcription":
        data = event.get("data", {})
        conversation_id = data.get("conversation_id")
        metadata = data.get("metadata", {})
        analysis = data.get("analysis", {})

        # Extract call details
        call_summary = analysis.get("transcript_summary")
        duration = metadata.get("call_duration_secs")
        credits_used = metadata.get("cost")

        # Extract the caller's phone number
        init_data = data.get("conversation_initiation_client_data", {})
        dynamic_vars = init_data.get("dynamic_variables", {}) if init_data else {}
        phone_number = dynamic_vars.get("phone_number") or dynamic_vars.get("system__caller_id") if dynamic_vars else None

        logger.info(f"Post-call webhook — Conversation: {conversation_id}, Phone: {phone_number}")

        if not phone_number:
            logger.warning("No phone number found in webhook payload, skipping.")
            return {"status": "received"}

        # Look up lead by phone number (the only field guaranteed to exist at creation)
        lead = await db["leads"].find_one({"phone_number": phone_number})

        if not lead:
            # Create a new lead with the data from the webhook
            now = datetime.now(timezone.utc)
            new_lead = {
                "name": "Unknown",
                "phone_number": phone_number,
                "call_summary": call_summary,
                "duration": duration,
                "credits_used": credits_used,
                "conversation_id": conversation_id,
                "created_at": now,
                "updated_at": now,
            }
            inserted = await db["leads"].insert_one(new_lead)
            logger.info(f"Created new lead {inserted.inserted_id} for phone: {phone_number}")
            return {"status": "received"}

        # Build update with only the fields present in the payload
        update_fields = {}
        if call_summary is not None:
            update_fields["call_summary"] = call_summary
        if duration is not None:
            update_fields["duration"] = duration
        if credits_used is not None:
            update_fields["credits_used"] = credits_used
        if conversation_id is not None:
            update_fields["conversation_id"] = conversation_id

        if update_fields:
            update_fields["updated_at"] = datetime.now(timezone.utc)
            await db["leads"].update_one(
                {"_id": lead["_id"]},
                {"$set": update_fields}
            )
            logger.info(f"Updated lead {lead['_id']} with post-call data")

    return {"status": "received"}
