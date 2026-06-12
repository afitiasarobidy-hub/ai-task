import uuid
import datetime
from sqlalchemy import Integer, Column, String, DateTime, Boolean
from db.session import Base


class Task(Base):
    __tablename__ = 'tasks'

    id          = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()), unique=True, nullable=False)
    title       = Column(String, nullable=False)
    description = Column(String, nullable=True)
    due_date    = Column(DateTime, nullable=True)
    start_time  = Column(String, nullable=True)
    end_time    = Column(String, nullable=True)
    remind_at   = Column(String, nullable=True)
    priority    = Column(Integer, nullable=False, default=2)
    completed   = Column(Boolean, default=False)
    created_at  = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)