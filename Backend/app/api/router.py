from fastapi import APIRouter

from app.modules.get_students_info.router import router as get_students_info_router
from app.modules.students.router import router as registrations_router
from app.modules.upload_files.router import router as question_upload_router
from app.modules.save_and_next.router import answers_router

api_router = APIRouter()
api_router.include_router(registrations_router, prefix="/registrations", tags=["registrations"])
api_router.include_router(question_upload_router)
api_router.include_router(get_students_info_router)
api_router.include_router(answers_router)
