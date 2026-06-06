import logging
from motor.motor_asyncio import AsyncIOMotorClient
from config import settings

logger = logging.getLogger(__name__)

class DatabaseManager:
    def __init__(self):
        self.client: AsyncIOMotorClient = None
        self.db = None

    async def connect_to_database(self):
        """Establish a connection to the MongoDB database."""
        logger.info("Connecting to MongoDB...")
        try:
            kwargs = {}
            if settings.MONGODB_ALLOW_INVALID_CERTS:
                kwargs["tlsAllowInvalidCertificates"] = True
            else:
                try:
                    import certifi
                    kwargs["tlsCAFile"] = certifi.where()
                except ImportError:
                    pass
            
            self.client = AsyncIOMotorClient(settings.MONGODB_URL, **kwargs)
            self.db = self.client[settings.DATABASE_NAME]
            
            # Simple ping test to verify connection
            await self.client.admin.command('ping')
            logger.info(f"Successfully connected to MongoDB database: '{settings.DATABASE_NAME}'")
        except Exception as e:
            logger.error(f"Failed to connect to MongoDB: {e}")
            raise e

    async def close_database_connection(self):
        """Close the connection to MongoDB."""
        if self.client:
            self.client.close()
            logger.info("MongoDB connection closed.")

# Singleton helper instance
db_manager = DatabaseManager()

def get_database():
    """Dependency injection helper to get the database instance."""
    if db_manager.db is None:
        raise RuntimeError("Database connection has not been initialized.")
    return db_manager.db
