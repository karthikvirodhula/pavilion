import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import db_manager
from config import settings
from routes.lead import router as lead_router
from routes.webhook import router as webhook_router
from routes.dashboard import router as dashboard_router

# Configure basic logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler()]
)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Setup: Connection to MongoDB on startup
    await db_manager.connect_to_database()
    yield
    # Teardown: Close connection to MongoDB on shutdown
    await db_manager.close_database_connection()

app = FastAPI(
    title="Voice Agents API",
    description="Voice Agents API connected to MongoDB Atlas",
    version="1.0.0",
    lifespan=lifespan
)

# CORS setup - adjust allowed origins as needed for production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes
app.include_router(lead_router)
app.include_router(webhook_router)
app.include_router(dashboard_router)

@app.get("/", tags=["Health"])
async def root():
    return {
        "status": "healthy"
    }

if __name__ == "__main__":
    logger.info(f"Starting server on {settings.HOST}:{settings.PORT}")
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=True
    )
