from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional


class TaskBase(BaseModel):
    title:       str            = Field(..., example="Finir le rapport")
    description: Optional[str] = None
    due_date:    Optional[datetime] = None
    start_time:  Optional[str] = None
    end_time:    Optional[str] = None
    remind_at:   Optional[str] = None
    priority:    int            = Field(default=2, ge=1, le=3)


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    title:       Optional[str]      = None
    description: Optional[str]      = None
    due_date:    Optional[datetime] = None
    start_time:  Optional[str]      = None
    end_time:    Optional[str]      = None
    remind_at:   Optional[str]      = None
    priority:    Optional[int]      = Field(None, ge=1, le=3)
    completed:   Optional[bool]     = None


class TaskResponse(TaskBase):
    id:         str
    completed:  bool
    created_at: datetime

    class Config:
        from_attributes = True