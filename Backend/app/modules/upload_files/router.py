from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.modules.upload_files import service
from app.modules.upload_files.schemas import PDFImportResponse

router = APIRouter(prefix="/questions", tags=["questions"])

@router.post("/import-pdf", response_model=PDFImportResponse)
async def import_pdf(
    set_name: str = Form(pattern="^[ABC]$"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> PDFImportResponse:
    if file.content_type != "application/pdf" and not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Upload a PDF file")
    contents = await file.read(service.MAX_PDF_BYTES + 1)
    result = service.import_questions_pdf(db, contents, set_name)
    return PDFImportResponse(**result)


