from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

ThicknessTier = Literal["thin", "standard", "brick"]
SpineStyle = Literal["classic-serif", "modern-bold", "minimalist-clean"]
SpineLayout = Literal["normal", "fit", "stacked"]
BookStatus = Literal["queued", "printed", "shelved"]
CoverPattern = Literal["botanical", "celestial", "editorial", "arch", "waves", "emblem"]
CoverMode = Literal["publisher", "custom", "studio"]
SheetMode = Literal["avery-94237", "letter-10up", "4x6"]
BambuPrinterId = Literal["a1-mini", "p1s"]
BookSizeMode = Literal["dimensional", "standard-only"]
BackCoverStyle = Literal["quote", "bookplate", "minimal"]
PrintQuality = Literal["normal", "best"]
LabelFinish = Literal["plain", "matte", "glossy"]


class BookQuoteModel(BaseModel):
    id: str
    text: str
    createdAt: str


class BookResponse(BaseModel):
    id: str
    title: str
    author: str
    pageCount: int
    thicknessTier: ThicknessTier
    spineStyle: SpineStyle
    spineLayout: SpineLayout = "fit"
    spineColor: str
    paletteSwatches: list[str]
    coverAccent: str
    coverPattern: CoverPattern
    coverMode: CoverMode = "studio"
    publisherCoverUrl: Optional[str] = None
    customCoverUrl: Optional[str] = None
    status: BookStatus
    rating: float
    finishDate: str
    finishYear: int
    isKindleUnlimited: bool
    genre: str
    isbn: str
    goodreadsUrl: str
    goodreadsReview: str
    quotes: list[BookQuoteModel]
    shelfLocation: str
    nfcTagId: Optional[str] = None
    printedAt: Optional[str] = None
    shelfOrder: int
    backCoverStyle: Optional[BackCoverStyle] = None
    backCoverText: Optional[str] = None


class BookCreate(BaseModel):
    title: str
    author: str
    pageCount: int = 320
    genre: str = "Fiction"
    isbn: str = ""
    isKindleUnlimited: bool = False
    coverPattern: CoverPattern = "editorial"
    paletteSwatches: list[str] = Field(
        default_factory=lambda: ["#2B4240", "#5E7C76", "#D9C8A9", "#8B5A3C"]
    )
    coverAccent: str = "#EADBC0"
    coverMode: CoverMode = "publisher"
    publisherCoverUrl: Optional[str] = None
    goodreadsUrl: str = ""
    goodreadsReview: str = ""
    rating: float = 4.5
    finishDate: str = "2026-11-27"
    initialStatus: BookStatus = "queued"
    spineLayout: SpineLayout = "fit"
    backCoverStyle: Optional[BackCoverStyle] = None
    backCoverText: Optional[str] = None


class BookPatch(BaseModel):
    title: Optional[str] = None
    author: Optional[str] = None
    pageCount: Optional[int] = None
    thicknessTier: Optional[ThicknessTier] = None
    spineStyle: Optional[SpineStyle] = None
    spineLayout: Optional[SpineLayout] = None
    spineColor: Optional[str] = None
    paletteSwatches: Optional[list[str]] = None
    coverAccent: Optional[str] = None
    coverPattern: Optional[CoverPattern] = None
    coverMode: Optional[CoverMode] = None
    publisherCoverUrl: Optional[str] = None
    customCoverUrl: Optional[str] = None
    status: Optional[BookStatus] = None
    rating: Optional[float] = None
    finishDate: Optional[str] = None
    finishYear: Optional[int] = None
    isKindleUnlimited: Optional[bool] = None
    genre: Optional[str] = None
    goodreadsReview: Optional[str] = None
    shelfLocation: Optional[str] = None
    backCoverStyle: Optional[BackCoverStyle] = None
    backCoverText: Optional[str] = None


class QuoteCreate(BaseModel):
    text: str


class ReorderRequest(BaseModel):
    orderedIds: list[str]


class PrintRequest(BaseModel):
    bookIds: list[str]
    mode: SheetMode = "avery-94237"
    commitImmediately: bool = True
    printQuality: Optional[PrintQuality] = None
    labelFinish: Optional[LabelFinish] = None


class ConfirmPrintRequest(BaseModel):
    bookIds: list[str]
    mode: SheetMode = "avery-94237"
    jobId: Optional[str] = None


class InkjetTestRequest(BaseModel):
    inkjetIp: str = ""
    cupsPrinterName: str = ""


class ResetLibraryRequest(BaseModel):
    mode: Literal["empty", "starter"] = "empty"


class SlotsUpdateRequest(BaseModel):
    usedSlots: list[int]
    mode: Optional[SheetMode] = None


class NfcClaimRequest(BaseModel):
    bookId: str


class RestockRequest(BaseModel):
    printerId: str
    plateId: str
    plateClearConfirmed: bool = False
    amsTrayIndex: Optional[int] = None
    uploadedPlateId: Optional[str] = None


class Configured3dPrinter(BaseModel):
    id: str
    model: BambuPrinterId = "a1-mini"
    name: str
    ip: str
    accessCode: str
    serial: str = ""
    filamentLabel: str = "Matte Ivory PLA"


class BambuTestRequest(BaseModel):
    ip: str
    accessCode: str
    serial: str = ""


class SharePayload(BaseModel):
    title: Optional[str] = None
    text: Optional[str] = None
    url: Optional[str] = None


class CsvImportConfirmRequest(BaseModel):
    drafts: list[BookCreate]
    destination: Literal["queued", "shelved"] = "queued"


class BulkStatusRequest(BaseModel):
    bookIds: list[str]
    status: BookStatus


class AdminConfigModel(BaseModel):
    a1MiniIp: str
    a1MiniAccessCode: str
    a1MiniSerial: str
    p1sIp: str
    p1sAccessCode: str
    p1sSerial: str
    cupsPrinterName: str
    inkjetIp: str = ""
    nfcPoolTotal: int
    nfcPoolPaired: int
    bookSizeMode: BookSizeMode = "dimensional"
    nfcEnabled: bool = True
    defaultBackCoverStyle: BackCoverStyle = "quote"
    wrapBleedEnabled: bool = False
    wrapBleedMm: float = 0.0
    printQuality: PrintQuality = "best"
    labelFinish: LabelFinish = "plain"
    plsTopMarginMm: float = 6.35
    plsLeftMarginMm: float = 30.16
    plsColGapMm: float = 3.18
    plsRowGapMm: float = 3.18
    configured3dPrinters: list[Configured3dPrinter] = Field(default_factory=list)
