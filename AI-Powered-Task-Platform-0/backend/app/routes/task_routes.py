from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from db.session import get_db
from app.schemas.task_schema import TaskCreate, TaskUpdate, TaskResponse
from app.services.task_service import create_task, get_tasks, update_task, delete_task
from app.services.ai_service import suggest_and_prioritize
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel
import json

router = APIRouter(prefix="/tasks", tags=["Tasks"])

# ── Gestionnaire de connexions WebSocket ─────────────────────────────
class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, message: dict):
        for ws in self.active.copy():
            try:
                await ws.send_text(json.dumps(message))
            except Exception:
                self.active.remove(ws)

manager = ConnectionManager()

# ── WebSocket endpoint ───────────────────────────────────────────────
@router.websocket("/ws/tasks")
async def websocket_endpoint(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)

# ── REST endpoints ───────────────────────────────────────────────────
@router.post("/", response_model=TaskResponse)
async def create_new_task(task: TaskCreate, db: Session = Depends(get_db)):
    new_task = create_task(db, task)
    await manager.broadcast({"type": "task_created", "task": TaskResponse.from_orm(new_task).dict()})
    return new_task

@router.get("/", response_model=List[TaskResponse])
def read_tasks(completed: Optional[bool] = None, db: Session = Depends(get_db)):
    return get_tasks(db, completed)

@router.put("/{task_id}", response_model=TaskResponse)
async def modify_task(task_id: UUID, task_update: TaskUpdate, db: Session = Depends(get_db)):
    updated = update_task(db, task_id, task_update)
    if updated is None:
        raise HTTPException(status_code=404, detail="Tâche introuvable")
    await manager.broadcast({"type": "task_updated", "task": TaskResponse.from_orm(updated).dict()})
    return updated

@router.delete("/{task_id}")
async def remove_task(task_id: UUID, db: Session = Depends(get_db)):
    deleted = delete_task(db, task_id)
    if deleted is None:
        raise HTTPException(status_code=404, detail="Tâche introuvable")
    await manager.broadcast({"type": "task_deleted", "task_id": str(task_id)})
    return {"message": f"Tâche {task_id} supprimée"}

# ── IA ───────────────────────────────────────────────────────────────
class AIRequest(BaseModel):
    title: str
    description: str = ""

@router.post("/ai-suggest")
def ai_suggest(request: AIRequest):
    return suggest_and_prioritize(request.title, request.description)