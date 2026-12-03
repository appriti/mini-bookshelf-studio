import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiBambuAdapter } from '../adapters/api/apiBambuAdapter';
import { apiRequest, checkBackendOnline } from '../adapters/api/apiClient';
import { apiNfcAdapter } from '../adapters/api/apiNfcAdapter';
import { apiPrintAdapter } from '../adapters/api/apiPrintAdapter';
import { INITIAL_NFC_BINDINGS, mockNfcAdapter } from '../adapters/mock/mockNfcAdapter';
import { buildWrapSheetSvgMarkup, mockPrintAdapter } from '../adapters/mock/mockPrintAdapter';
import { RESTOCK_PLATES, mockBambuAdapter } from '../adapters/mock/mockBambuAdapter';
import { SEED_BOOKS } from '../adapters/mock/seedBooks';
import type {
  BackCoverStyle,
  Book,
  BookDraft,
  CoverMode,
  CoverPattern,
  SpineLayout,
  SpineStyle,
  ThicknessTier,
} from '../types/book';
import type { LabelFinish, PrintQuality, SheetMode, WrapBleedMm } from '../types/print';
import type {
  AdminConfig,
  BambuPrinterId,
  BambuPrinterState,
  BookSizeMode,
  Configured3dPrinter,
  UploadedPlate,
} from '../types/workshop';
import { inferThicknessTier, SHEET_CONFIGS } from '../utils/bookGeometry';
import { clearNfcCraftLog } from '../utils/nfcCraftSession';

const CRAFT_STEP_STORAGE_KEY = 'exlibris_craft_step';

function readStoredCraftStep(): CraftLaneStep {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.sessionStorage.getItem(CRAFT_STEP_STORAGE_KEY);
    if (raw === '1' || raw === '2' || raw === '3' || raw === '4') {
      return Number(raw) as CraftLaneStep;
    }
  } catch {
    // ignore storage access errors
  }
  return 1;
}

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'warm' | 'sage';
  action?: ToastAction;
  durationMs?: number;
}

export interface PushToastOptions {
  tone?: 'warm' | 'sage';
  action?: ToastAction;
  durationMs?: number;
}

export interface CoverFetchStatus {
  running: boolean;
  total: number;
  completed: number;
  found: number;
}

export interface PendingPrintSheet {
  jobId: string;
  bookIds: string[];
  mode: SheetMode;
  dispatchMode: string;
  message: string;
}

export type CraftLaneStep = 1 | 2 | 3 | 4;

export interface RecoveryBookmark {
  active: boolean;
  step: CraftLaneStep;
  savedAt: number;
  note?: string;
}

interface StudioContextValue {
  initialLoaded: boolean;
  backendConnected: boolean;
  books: Book[];
  queuedCount: number;
  openSlotCount: number;
  selectedYear: number | 'all';
  setSelectedYear: (year: number | 'all') => void;
  lastViewedBookId: string;
  setLastViewedBookId: (id: string) => void;
  usedSlots: number[];
  sheetMode: SheetMode;
  setSheetMode: (mode: SheetMode) => void;
  selectedPrintIds: string[];
  togglePrintSelection: (bookId: string) => void;
  fillOpenSlots: (candidateIds: string[]) => void;
  selectAllQueuedForPrint: () => void;
  clearPrintSelection: () => void;
  toggleSlotUsed: (slotIndex: number) => void;
  resetLetterSheet: () => Promise<void>;
  printSelectedBooks: () => Promise<void>;
  confirmPendingPrint: () => Promise<void>;
  dismissPendingPrint: () => void;
  clearPrintError: () => void;
  pendingPrintSheet: PendingPrintSheet | null;
  printError: string | null;
  downloadSheetPreview: () => Promise<void>;
  addBook: (draft: BookDraft) => Promise<Book>;
  updateBook: (bookId: string, patch: Partial<Book>) => Promise<void>;
  deleteBook: (bookId: string) => Promise<void>;
  bulkUpdateBookStatus: (bookIds: string[], status: 'queued' | 'printed' | 'shelved') => Promise<void>;
  addQuoteToBook: (bookId: string, quoteText: string) => Promise<void>;
  reorderShelfBooks: (orderedIds: string[]) => Promise<void>;
  customizeSpine: (
    bookId: string,
    patch: {
      spineStyle?: SpineStyle;
      spineLayout?: SpineLayout;
      spineColor?: string;
      thicknessTier?: ThicknessTier;
      coverMode?: CoverMode;
      customCoverUrl?: string;
      coverPattern?: CoverPattern;
      paletteSwatches?: [string, string, string, string];
      backCoverStyle?: BackCoverStyle | null;
      backCoverText?: string | null;
    }
  ) => Promise<void>;
  bookSizeMode: BookSizeMode;
  nfcEnabled: boolean;
  defaultBackCoverStyle: BackCoverStyle;
  wrapBleedEnabled: boolean;
  wrapBleedMm: WrapBleedMm;
  printQuality: PrintQuality;
  labelFinish: LabelFinish;
  setBookSizeMode: (mode: BookSizeMode) => Promise<void>;
  setNfcEnabled: (enabled: boolean) => Promise<void>;
  setDefaultBackCoverStyle: (style: BackCoverStyle) => Promise<void>;
  setWrapBleedEnabled: (enabled: boolean) => Promise<void>;
  setWrapBleedMm: (mm: WrapBleedMm) => Promise<void>;
  setPrintQuality: (quality: PrintQuality) => Promise<void>;
  setLabelFinish: (finish: LabelFinish) => Promise<void>;
  configured3dPrinters: Configured3dPrinter[];
  save3dPrinter: (printer: Configured3dPrinter) => Promise<void>;
  remove3dPrinter: (printerId: string) => Promise<void>;
  removeInkjetPrinter: () => Promise<void>;
  uploadCoverFile: (bookId: string, file: File) => Promise<void>;
  fetchPublisherCover: (bookId: string) => Promise<void>;
  coverFetchStatus: CoverFetchStatus;
  startBulkCoverFetch: () => Promise<void>;
  refreshBooks: () => Promise<void>;
  queueBookForReprint: (bookId: string) => void;
  nfcBindings: Record<string, string>;
  claimNfcTag: (tagId: string, bookId: string) => Promise<void>;
  printers: BambuPrinterState[];
  uploadedPlates: UploadedPlate[];
  selectedPrinterId: BambuPrinterId;
  setSelectedPrinterId: (id: BambuPrinterId) => void;
  refreshPrinters: (force?: boolean) => Promise<void>;
  uploadRestockPlate: (formData: FormData) => Promise<UploadedPlate>;
  deleteRestockPlate: (plateId: string) => Promise<void>;
  startRestock: (
    printerId: BambuPrinterId,
    plateId: string,
    options?: { amsTrayIndex?: number; uploadedPlateId?: string }
  ) => Promise<void>;
  finishActivePrintNow: (printerId: BambuPrinterId) => Promise<void>;
  togglePrinterOfflineMock: (printerId: BambuPrinterId) => Promise<void>;
  importBooksFromDrafts: (
    drafts: BookDraft[],
    destination?: 'queued' | 'shelved'
  ) => Promise<void>;
  adminConfig: AdminConfig;
  updateAdminConfig: (patch: Partial<AdminConfig>) => Promise<void>;
  resetLibrary: (mode: 'empty' | 'starter') => Promise<void>;
  toasts: ToastMessage[];
  liveAnnouncement: string;
  pushToast: (text: string, toneOrOptions?: 'warm' | 'sage' | PushToastOptions) => void;
  dismissToast: (id: string) => void;
  dismissAllToasts: () => void;
  checkedBookIds: string[];
  markBookChecked: (bookId: string) => void;
  craftStep: CraftLaneStep;
  setCraftStep: (step: CraftLaneStep) => void;
  craftPeekIndex: number;
  setCraftPeekIndex: (idx: number) => void;
  craftCompletedSessionCount: number;
  incrementCraftSessionCount: () => void;
  recoveryBookmark: RecoveryBookmark | null;
  triggerDistractionRecovery: (note?: string) => void;
  dismissRecoveryBookmark: () => void;
  stageSingleBookForCraft: (bookId: string) => CraftLaneStep;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [books, setBooks] = useState<Book[]>(SEED_BOOKS);
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(2026);
  const [lastViewedBookId, setLastViewedBookId] = useState<string>('bk-01');
  const [usedSlots, setUsedSlots] = useState<number[]>([0, 1]);
  const [sheetMode, setSheetModeState] = useState<SheetMode>('avery-94237');
  const [selectedPrintIds, setSelectedPrintIds] = useState<string[]>(() =>
    SEED_BOOKS.filter((b) => b.status === 'queued').slice(0, 4).map((b) => b.id)
  );
  const [coverFetchStatus, setCoverFetchStatus] = useState<CoverFetchStatus>({
    running: false,
    total: 0,
    completed: 0,
    found: 0,
  });
  const [nfcBindings, setNfcBindings] = useState<Record<string, string>>(INITIAL_NFC_BINDINGS);
  const [printers, setPrinters] = useState<BambuPrinterState[]>([]);
  const [uploadedPlates, setUploadedPlates] = useState<UploadedPlate[]>([]);
  const [selectedPrinterId, setSelectedPrinterId] = useState<BambuPrinterId>('a1-mini');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [checkedBookIds, setCheckedBookIds] = useState<string[]>([]);
  const [pendingPrintSheet, setPendingPrintSheet] = useState<PendingPrintSheet | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [craftStep, setCraftStepState] = useState<CraftLaneStep>(() => readStoredCraftStep());
  const setCraftStep = useCallback((step: CraftLaneStep) => {
    setCraftStepState(step);
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(CRAFT_STEP_STORAGE_KEY, String(step));
      } catch {
        // ignore storage access errors
      }
    }
  }, []);
  const [craftPeekIndex, setCraftPeekIndex] = useState<number>(0);
  const [craftCompletedSessionCount, setCraftCompletedSessionCount] = useState<number>(0);
  const [recoveryBookmark, setRecoveryBookmark] = useState<RecoveryBookmark | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const [adminConfig, setAdminConfig] = useState<AdminConfig>({
    a1MiniIp: '192.168.1.44',
    a1MiniAccessCode: '84920173',
    a1MiniSerial: '0309BA481200491',
    p1sIp: '192.168.1.48',
    p1sAccessCode: '51903382',
    p1sSerial: '01P00A391800712',
    cupsPrinterName: 'Canon_PIXMA_Craft_Inkjet',
    inkjetIp: '',
    nfcPoolTotal: 100,
    nfcPoolPaired: Object.keys(INITIAL_NFC_BINDINGS).length,
    bookSizeMode: 'dimensional',
    nfcEnabled: true,
    defaultBackCoverStyle: 'quote',
    wrapBleedEnabled: false,
    wrapBleedMm: 0,
    printQuality: 'best',
    labelFinish: 'plain',
    plsTopMarginMm: 6.35,
    plsLeftMarginMm: 30.16,
    plsColGapMm: 3.18,
    plsRowGapMm: 3.18,
    configured3dPrinters: [],
  });

  const bookSizeMode: BookSizeMode = adminConfig.bookSizeMode ?? 'dimensional';
  const nfcEnabled: boolean = adminConfig.nfcEnabled ?? true;
  const defaultBackCoverStyle: BackCoverStyle = adminConfig.defaultBackCoverStyle ?? 'quote';
  const rawBleedMm = adminConfig.wrapBleedMm;
  const wrapBleedMm: WrapBleedMm =
    rawBleedMm === 0 || rawBleedMm === 0.75 || rawBleedMm === 1.5
      ? rawBleedMm
      : adminConfig.wrapBleedEnabled
        ? 1.5
        : 0;
  const wrapBleedEnabled: boolean = wrapBleedMm > 0;
  const printQuality: PrintQuality = adminConfig.printQuality === 'normal' ? 'normal' : 'best';
  const labelFinish: LabelFinish =
    adminConfig.labelFinish === 'matte' || adminConfig.labelFinish === 'glossy'
      ? adminConfig.labelFinish
      : 'plain';
  const configured3dPrinters: Configured3dPrinter[] = adminConfig.configured3dPrinters ?? [];

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const online = await checkBackendOnline();
        if (!active) return;
        setBackendConnected(online);

        if (online) {
          try {
            const [apiBooks, slotsRes, bindings, apiCfg, apiPlates] = await Promise.all([
              apiRequest<Book[]>('/api/books'),
              apiRequest<{ usedSlots: number[]; mode: SheetMode }>('/api/print/slots'),
              apiRequest<Record<string, string>>('/api/nfc'),
              apiRequest<AdminConfig>('/api/workshop/config'),
              apiBambuAdapter.listPlates().catch(() => [] as UploadedPlate[]),
            ]);
            if (!active) return;
            setBooks(apiBooks);
            const initMode = slotsRes.mode || 'avery-94237';
            const initCap = initMode === 'letter-10up' ? 10 : 8;
            const initUsedCount = slotsRes.usedSlots.filter(
              (idx) => idx >= 0 && idx < initCap
            ).length;
            const initOpen =
              initMode === '4x6' ? 2 : Math.max(0, initCap - initUsedCount);
            setSelectedPrintIds(
              apiBooks
                .filter((b) => b.status === 'queued')
                .slice(0, Math.min(4, initOpen))
                .map((b) => b.id)
            );
            setUsedSlots(slotsRes.usedSlots);
            setSheetModeState(initMode);
            setNfcBindings(bindings);
            setAdminConfig(apiCfg);
            setUploadedPlates(apiPlates);

            // Poll printer LAN telemetry non-blocking so slow/offline printers never stall Workshop UI
            apiBambuAdapter
              .getPrinters()
              .then((apiPrinters) => {
                if (active) setPrinters(apiPrinters);
              })
              .catch(() => {});
            return;
          } catch {
            // Fall back cleanly to Phase 1 mock adapters
          }
        }

        const [mockPrinters, mockSlots] = await Promise.all([
          mockBambuAdapter.getPrinters(),
          mockPrintAdapter.getLetterUsedSlots(),
        ]);
        if (!active) return;
        setPrinters(mockPrinters);
        setUsedSlots(mockSlots);
      } finally {
        if (active) setInitialLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Poll live printer progress when any printer is printing
  useEffect(() => {
    const hasPrinting = printers.some((p) => p.status === 'printing');
    if (!hasPrinting) return;

    const timer = window.setInterval(async () => {
      if (backendConnected) {
        try {
          const latest = await apiBambuAdapter.getPrinters();
          setPrinters(latest);
          return;
        } catch {
          // ignore transient poll errors
        }
      }
      setPrinters((prev) =>
        prev.map((p) => {
          if (p.status !== 'printing') return p;
          const nextPct = Math.min(100, (p.progressPercent ?? 0) + 8);
          if (nextPct >= 100) {
            return {
              ...p,
              status: 'ready',
              statusLabel: `${p.id === 'a1-mini' ? 'A1 Mini' : 'P1S'} is ready`,
              progressPercent: undefined,
              activePlateTitle: undefined,
              etaMinutes: undefined,
            };
          }
          return {
            ...p,
            progressPercent: nextPct,
            statusLabel: `Printing • ${nextPct}%`,
            etaMinutes: Math.max(10, Math.round(((100 - nextPct) / 100) * 320)),
          };
        })
      );
    }, 2400);

    return () => window.clearInterval(timer);
  }, [backendConnected, printers]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAllToasts = useCallback(() => {
    setToasts([]);
    document.querySelectorAll<HTMLElement>('.studio-toast').forEach((el) => {
      const htmlEl = el as HTMLElement & { hidePopover?: () => void };
      try {
        htmlEl.hidePopover?.();
      } catch {
        // ignore if already closed or unsupported
      }
      el.classList.remove(':popover-open');
    });
  }, []);

  const pushToast = useCallback(
    (text: string, toneOrOptions?: 'warm' | 'sage' | PushToastOptions) => {
      const opts: PushToastOptions =
        typeof toneOrOptions === 'string'
          ? { tone: toneOrOptions }
          : toneOrOptions ?? {};
      const tone = opts.tone ?? 'warm';
      const announcement = opts.action ? `${text}. Actions available` : text;
      setLiveAnnouncement(announcement);
      const navWithNotify = navigator as Navigator & { ariaNotify?: (msg: string) => void };
      if (typeof navWithNotify.ariaNotify === 'function') {
        navWithNotify.ariaNotify(announcement);
      }

      if (document.querySelector('dialog[open], dialog:modal')) {
        return;
      }

      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [
        ...prev.slice(-2),
        { id, text, tone, action: opts.action, durationMs: opts.durationMs },
      ]);
    },
    []
  );

  const markBookChecked = useCallback((bookId: string) => {
    setCheckedBookIds((prev) => (prev.includes(bookId) ? prev : [...prev, bookId]));
  }, []);

  const queuedCount = useMemo(
    () => books.filter((b) => b.status === 'queued').length,
    [books]
  );

  const openSlotCount = useMemo(() => {
    if (sheetMode === '4x6') return 2;
    const cap = sheetMode === 'letter-10up' ? 10 : 8;
    const activeUsedCount = usedSlots.filter((idx) => idx >= 0 && idx < cap).length;
    return Math.max(0, cap - activeUsedCount);
  }, [sheetMode, usedSlots]);

  const setSheetMode = useCallback(
    (mode: SheetMode) => {
      setSheetModeState(mode);
      if (backendConnected) {
        apiRequest('/api/print/slots', {
          method: 'PUT',
          body: JSON.stringify({ usedSlots, mode }),
        }).catch(() => {});
      }
    },
    [backendConnected, usedSlots]
  );

  const togglePrintSelection = useCallback(
    (bookId: string) => {
      if (selectedPrintIds.includes(bookId)) {
        setSelectedPrintIds((prev) => prev.filter((id) => id !== bookId));
        return;
      }
      if (openSlotCount === 0) {
        pushToast('This sheet is full — tap "Fresh Sheet" to start a new one');
        return;
      }
      if (selectedPrintIds.length >= openSlotCount) {
        pushToast(
          `Sheet holds ${openSlotCount} cover${openSlotCount === 1 ? '' : 's'} — uncheck one or print this sheet first`
        );
        return;
      }
      setSelectedPrintIds((prev) => [...prev, bookId]);
    },
    [openSlotCount, pushToast, selectedPrintIds]
  );

  const fillOpenSlots = useCallback(
    (candidateIds: string[]) => {
      if (openSlotCount === 0) {
        pushToast('No open spots left — tap "Fresh Sheet" first');
        return;
      }
      setSelectedPrintIds(candidateIds.slice(0, openSlotCount));
    },
    [openSlotCount, pushToast]
  );

  const selectAllQueuedForPrint = useCallback(() => {
    const queuedIds = books.filter((b) => b.status === 'queued').map((b) => b.id);
    setSelectedPrintIds(queuedIds.slice(0, Math.max(openSlotCount, 0)));
  }, [books, openSlotCount]);

  const clearPrintSelection = useCallback(() => {
    setSelectedPrintIds([]);
  }, []);

  const toggleSlotUsed = useCallback(
    (slotIndex: number) => {
      setUsedSlots((prev) => {
        const next = prev.includes(slotIndex)
          ? prev.filter((i) => i !== slotIndex)
          : [...prev, slotIndex].sort((a, b) => a - b);
        if (backendConnected) {
          apiRequest('/api/print/slots', {
            method: 'PUT',
            body: JSON.stringify({ usedSlots: next, mode: sheetMode }),
          }).catch(() => {});
        } else {
          mockPrintAdapter.setLetterUsedSlots?.(next).catch(() => {});
        }
        return next;
      });
    },
    [backendConnected, sheetMode]
  );

  const resetLetterSheet = useCallback(async () => {
    const previousSlots = [...usedSlots];
    if (backendConnected) {
      await apiPrintAdapter.resetLetterSheet();
    } else {
      await mockPrintAdapter.resetLetterSheet();
    }
    setUsedSlots([]);
    if (previousSlots.length > 0) {
      pushToast('Loaded fresh sheet — all spots open', {
        tone: 'sage',
        durationMs: 5000,
        action: {
          label: 'Undo',
          onClick: async () => {
            setUsedSlots(previousSlots);
            if (backendConnected) {
              await apiRequest('/api/print/slots', {
                method: 'PUT',
                body: JSON.stringify({ usedSlots: previousSlots, mode: sheetMode }),
              }).catch(() => {});
            } else {
              await mockPrintAdapter.setLetterUsedSlots?.(previousSlots);
            }
            pushToast('Restored your peeled sticker spots');
          },
        },
      });
    } else {
      pushToast('Sheet is fresh — all spots open', 'sage');
    }
  }, [backendConnected, pushToast, sheetMode, usedSlots]);

  const clearPrintError = useCallback(() => {
    setPrintError(null);
  }, []);

  const dismissPendingPrint = useCallback(() => {
    setPendingPrintSheet(null);
    pushToast('Kept sheet & books in Waiting to Print — ready to retry');
  }, [pushToast]);

  const confirmPendingPrint = useCallback(async () => {
    if (!pendingPrintSheet) return;
    const prevPending = pendingPrintSheet;
    const { bookIds, mode, jobId } = pendingPrintSheet;
    const prevSlots = [...usedSlots];
    const prevSelectedIds = [...selectedPrintIds];
    const prevBookSnapshots = books
      .filter((b) => bookIds.includes(b.id))
      .map((b) => ({
        id: b.id,
        status: b.status,
        shelfLocation: b.shelfLocation,
        printedAt: b.printedAt,
      }));

    let committedIds = bookIds;
    let sheetAutoReset = false;
    if (backendConnected && apiPrintAdapter.confirmPrintedSheet) {
      try {
        const res = await apiPrintAdapter.confirmPrintedSheet(bookIds, mode, jobId);
        if (Array.isArray(res.usedSlots)) {
          setUsedSlots(res.usedSlots);
        }
        if (Array.isArray(res.committedBookIds)) {
          committedIds = res.committedBookIds;
        }
        sheetAutoReset = Boolean(res.sheetAutoReset);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update printed sheet';
        setPrintError(msg);
        pushToast(msg);
        return;
      }
    } else if (mockPrintAdapter.confirmPrintedSheet) {
      const res = await mockPrintAdapter.confirmPrintedSheet(bookIds, mode, jobId);
      setUsedSlots(res.usedSlots);
      committedIds = res.committedBookIds;
      sheetAutoReset = Boolean(res.sheetAutoReset);
    }

    const nowIso = new Date().toISOString();
    const nfcActive = adminConfig.nfcEnabled !== false;
    setBooks((prev) =>
      prev.map((b) =>
        committedIds.includes(b.id)
          ? {
              ...b,
              status: !nfcActive || b.status === 'shelved' ? 'shelved' : 'printed',
              shelfLocation:
                !nfcActive && b.status !== 'shelved' ? `${b.finishYear} Top Ledge` : b.shelfLocation,
              printedAt: nowIso,
            }
          : b
      )
    );
    setSelectedPrintIds((prev) => prev.filter((id) => !committedIds.includes(id)));
    setPendingPrintSheet(null);
    setPrintError(null);
    setCraftStep(4);
    if (!nfcActive) {
      setCraftCompletedSessionCount((prev) => prev + 1);
    }

    const count = committedIds.length;
    const toastMessage = sheetAutoReset
      ? `Marked ${count} cover${count === 1 ? '' : 's'} printed — sheet finished, ready for a fresh sheet`
      : `Marked ${count} cover${count === 1 ? '' : 's'} printed & updated sheet`;
    pushToast(toastMessage, {
      tone: 'sage',
      durationMs: 5000,
      action: {
        label: 'Undo',
        onClick: async () => {
          setUsedSlots(prevSlots);
          if (backendConnected) {
            await apiRequest('/api/print/slots', {
              method: 'PUT',
              body: JSON.stringify({ usedSlots: prevSlots, mode: prevPending.mode }),
            }).catch(() => {});
          } else {
            await mockPrintAdapter.setLetterUsedSlots?.(prevSlots);
          }
          const snapshotById = new Map(prevBookSnapshots.map((s) => [s.id, s]));
          setBooks((curr) =>
            curr.map((b) => {
              const snap = snapshotById.get(b.id);
              return snap
                ? {
                    ...b,
                    status: snap.status,
                    shelfLocation: snap.shelfLocation,
                    printedAt: snap.printedAt,
                  }
                : b;
            })
          );
          if (backendConnected) {
            const byStatus = new Map<string, string[]>();
            for (const snap of prevBookSnapshots) {
              const arr = byStatus.get(snap.status) ?? [];
              arr.push(snap.id);
              byStatus.set(snap.status, arr);
            }
            for (const [st, ids] of byStatus) {
              await apiRequest('/api/books/bulk-status', {
                method: 'POST',
                body: JSON.stringify({ bookIds: ids, status: st }),
              }).catch(() => {});
            }
          }
          setSelectedPrintIds(prevSelectedIds);
          setPendingPrintSheet(prevPending);
          pushToast('Undid print confirmation — sheet & books restored');
        },
      },
    });
  }, [
    adminConfig.nfcEnabled,
    backendConnected,
    books,
    pendingPrintSheet,
    pushToast,
    selectedPrintIds,
    usedSlots,
  ]);

  const openWrapPdfBlob = useCallback((pdfBlob: Blob, mode: SheetMode, preferNewTab: boolean) => {
    const url = URL.createObjectURL(pdfBlob);
    if (preferNewTab) {
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (win) {
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        return;
      }
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = `ex-libris-wraps-${mode}.pdf`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, []);

  const printSelectedBooks = useCallback(async () => {
    const sheetIds = selectedPrintIds.slice(0, openSlotCount);
    if (sheetIds.length === 0) return;

    setPrintError(null);
    const count = sheetIds.length;
    const sheetCfg = SHEET_CONFIGS[sheetMode];
    const qualityLabel = printQuality === 'best' ? 'Best Quality' : 'Normal Quality';
    const finishLabel =
      labelFinish === 'matte'
        ? 'Matte Label'
        : labelFinish === 'glossy'
          ? 'Glossy Label'
          : 'Loaded Tray';

    if (backendConnected) {
      try {
        const res = await apiPrintAdapter.sendToInkjet(sheetIds, sheetMode, {
          printQuality,
          labelFinish,
        });
        const pendingIds = res.pendingBookIds ?? sheetIds;

        if (res.needsBrowserPrint || res.status === 'manual-required') {
          const pdfBlob = await apiPrintAdapter.generateWrapPdf(sheetIds, sheetMode);
          openWrapPdfBlob(pdfBlob, sheetMode, true);
          setPendingPrintSheet({
            jobId: res.jobId,
            bookIds: pendingIds,
            mode: sheetMode,
            dispatchMode: res.dispatchMode ?? 'browser-print',
            message:
              res.message ??
              `Opened 100%-scale PDF for your printer. Print at Actual Size (100%), then confirm below once it looks good.`,
          });
          pushToast('Opened 100%-scale PDF — confirm below once printed', 'sage');
          return;
        }

        const printerLabel = adminConfig.cupsPrinterName || 'Your Printer';
        setPendingPrintSheet({
          jobId: res.jobId,
          bookIds: pendingIds,
          mode: sheetMode,
          dispatchMode: res.dispatchMode ?? 'cups',
          message: `Sent ${count} cover${count === 1 ? '' : 's'} to ${printerLabel} (${sheetCfg.shortPlainLabel} · ${qualityLabel} · ${finishLabel}). Confirm below once the sheet prints cleanly.`,
        });
        pushToast(`Sent ${count} cover${count === 1 ? '' : 's'} to ${printerLabel} — awaiting print check`, 'sage');
        return;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not reach printer — your sheet & books were kept intact.';
        setPrintError(msg);
        pushToast('Print failed — your sheet & books were kept intact');
        return;
      }
    }

    const mockRes = await mockPrintAdapter.sendToInkjet(sheetIds, sheetMode, {
      printQuality,
      labelFinish,
    });
    setPendingPrintSheet({
      jobId: mockRes.jobId,
      bookIds: sheetIds,
      mode: sheetMode,
      dispatchMode: 'simulated',
      message: `Prepared ${count} cover${count === 1 ? '' : 's'} (${sheetCfg.shortPlainLabel} · ${qualityLabel} · ${finishLabel}) in preview mode. Confirm below to mark them printed.`,
    });
    pushToast(`Sent ${count} cover${count === 1 ? '' : 's'} — confirm once printed`, 'sage');
  }, [
    adminConfig.cupsPrinterName,
    backendConnected,
    labelFinish,
    openSlotCount,
    openWrapPdfBlob,
    printQuality,
    pushToast,
    selectedPrintIds,
    sheetMode,
  ]);

  const downloadSheetPreview = useCallback(async () => {
    const sheetIds = selectedPrintIds.slice(0, openSlotCount);
    const selectedBooks = books.filter((b) => sheetIds.includes(b.id));
    const list = selectedBooks.length > 0 ? selectedBooks : books.slice(0, Math.min(2, openSlotCount || 2));
    const ids = list.map((b) => b.id);

    setPrintError(null);

    if (backendConnected) {
      try {
        const pdfBlob = await apiPrintAdapter.generateWrapPdf(ids, sheetMode);
        openWrapPdfBlob(pdfBlob, sheetMode, false);
        if (sheetIds.length > 0) {
          setPendingPrintSheet({
            jobId: `pdf-${Date.now().toString().slice(-5)}`,
            bookIds: sheetIds,
            mode: sheetMode,
            dispatchMode: 'pdf-download',
            message: `Downloaded 100%-scale PDF (${sheetIds.length} cover${sheetIds.length === 1 ? '' : 's'}). Once printed, confirm below to update your sheet map.`,
          });
        }
        pushToast(
          `Downloaded 300 DPI PDF (${list.length} book${list.length === 1 ? '' : 's'})`,
          'sage'
        );
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not build wrap PDF';
        setPrintError(msg);
        pushToast(msg);
        return;
      }
    }

    const svg = buildWrapSheetSvgMarkup(list, sheetMode);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ex-libris-wraps-${sheetMode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Saved 100%-scale wrap sheet (${list.length} book${list.length === 1 ? '' : 's'})`);
  }, [backendConnected, books, openSlotCount, openWrapPdfBlob, pushToast, selectedPrintIds, sheetMode]);

  const addBook = useCallback(
    async (draft: BookDraft): Promise<Book> => {
      const stageAddedBook = (book: Book) => {
        setBooks((prev) => [book, ...prev]);
        setSelectedYear(book.finishYear);
        if (selectedPrintIds.length < openSlotCount) {
          setSelectedPrintIds((prev) =>
            prev.includes(book.id) || prev.length >= openSlotCount ? prev : [...prev, book.id]
          );
          pushToast(`Added "${book.title}" to your shelf & next open sticker spot`);
        } else {
          pushToast(`Added "${book.title}" — current sheet is full, saved for your next sheet`);
        }
      };

      if (backendConnected) {
        try {
          const created = await apiRequest<Book>('/api/books', {
            method: 'POST',
            body: JSON.stringify({
              ...draft,
              publisherCoverUrl: draft.coverUrl ?? undefined,
            }),
          });
          stageAddedBook(created);
          // Kick off cover-fetch status polling immediately so real cover & spine colors sync live
          apiRequest<CoverFetchStatus>('/api/books/cover-fetch-status')
            .then((status) => {
              setCoverFetchStatus(status);
              if (!status.running) {
                window.setTimeout(() => {
                  apiRequest<Book[]>('/api/books')
                    .then((fresh) => setBooks(fresh))
                    .catch(() => {});
                }, 1200);
              }
            })
            .catch(() => {});
          return created;
        } catch {
          // fall back to local creation
        }
      }

      const finishDate = draft.finishDate || '2026-11-27';
      const finishYear = parseInt(finishDate.slice(0, 4), 10) || 2026;
      const newBook: Book = {
        id: `bk-${Date.now().toString().slice(-5)}`,
        title: draft.title,
        author: draft.author,
        pageCount: draft.pageCount,
        thicknessTier: inferThicknessTier(draft.pageCount),
        spineStyle: 'classic-serif',
        spineColor: draft.paletteSwatches[0],
        paletteSwatches: draft.paletteSwatches,
        coverAccent: draft.coverAccent,
        coverPattern: draft.coverPattern,
        coverMode: 'studio',
        publisherCoverUrl: `https://covers.openlibrary.org/b/isbn/${draft.isbn}-L.jpg?default=false`,
        status: 'queued',
        rating: draft.rating ?? 4.5,
        finishDate,
        finishYear,
        isKindleUnlimited: draft.isKindleUnlimited,
        genre: draft.genre,
        isbn: draft.isbn,
        goodreadsUrl: draft.goodreadsUrl,
        goodreadsReview: draft.goodreadsReview ?? '',
        quotes: [],
        shelfLocation: 'Print Queue',
        shelfOrder: books.length + 1,
      };
      stageAddedBook(newBook);
      return newBook;
    },
    [backendConnected, books.length, openSlotCount, pushToast, selectedPrintIds.length]
  );

  const updateBook = useCallback(
    async (bookId: string, patch: Partial<Book>) => {
      setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b)));
      if (backendConnected) {
        try {
          const updated = await apiRequest<Book>(`/api/books/${bookId}`, {
            method: 'PATCH',
            body: JSON.stringify(patch),
          });
          setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
        } catch {
          // keep optimistic update
        }
      }
    },
    [backendConnected]
  );

  const deleteBook = useCallback(
    async (bookId: string) => {
      const target = books.find((b) => b.id === bookId);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      setSelectedPrintIds((prev) => prev.filter((id) => id !== bookId));
      if (target?.nfcTagId) {
        setNfcBindings((prev) => {
          const next = { ...prev };
          delete next[target.nfcTagId!];
          return next;
        });
      }
      if (backendConnected) {
        try {
          await apiRequest(`/api/books/${bookId}`, { method: 'DELETE' });
        } catch {
          // ignore
        }
      }
      if (target) {
        pushToast(`Removed "${target.title}" from your shelf`);
      }
    },
    [backendConnected, books, pushToast]
  );

  const addQuoteToBook = useCallback(
    async (bookId: string, quoteText: string) => {
      const trimmed = quoteText.trim();
      if (!trimmed) return;

      if (backendConnected) {
        try {
          const updated = await apiRequest<Book>(`/api/books/${bookId}/quotes`, {
            method: 'POST',
            body: JSON.stringify({ text: trimmed }),
          });
          setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
          pushToast('Saved quote to library card', 'sage');
          return;
        } catch {
          // fall back
        }
      }

      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId
            ? {
                ...b,
                quotes: [
                  ...b.quotes,
                  {
                    id: `q-${Date.now().toString().slice(-5)}`,
                    text: trimmed,
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                ],
              }
            : b
        )
      );
      pushToast('Saved quote to library card', 'sage');
    },
    [backendConnected, pushToast]
  );

  const reorderShelfBooks = useCallback(
    async (orderedIds: string[]) => {
      setBooks((prev) => {
        const orderMap = new Map<string, number>();
        orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));
        return prev.map((b) =>
          orderMap.has(b.id) ? { ...b, shelfOrder: orderMap.get(b.id)! } : b
        );
      });
      if (backendConnected) {
        apiRequest('/api/books/reorder', {
          method: 'PUT',
          body: JSON.stringify({ orderedIds }),
        }).catch(() => {});
      }
    },
    [backendConnected]
  );

  const customizeSpine = useCallback(
    async (
      bookId: string,
      patch: {
        spineStyle?: SpineStyle;
        spineLayout?: SpineLayout;
        spineColor?: string;
        thicknessTier?: ThicknessTier;
        coverMode?: CoverMode;
        customCoverUrl?: string;
        coverPattern?: CoverPattern;
        paletteSwatches?: [string, string, string, string];
        backCoverStyle?: BackCoverStyle | null;
        backCoverText?: string | null;
      }
    ) => {
      markBookChecked(bookId);
      setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b)));
      if (backendConnected) {
        try {
          const payload = { ...patch };
          // Don't overwrite persisted custom_cover_path with a huge data URL in PATCH
          if (payload.customCoverUrl && payload.customCoverUrl.startsWith('data:')) {
            delete payload.customCoverUrl;
          }
          const updated = await apiRequest<Book>(`/api/books/${bookId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          });
          setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
        } catch {
          // keep optimistic update
        }
      }
    },
    [backendConnected, markBookChecked]
  );

  const uploadCoverFile = useCallback(
    async (bookId: string, file: File) => {
      if (backendConnected) {
        try {
          const form = new FormData();
          form.append('file', file);
          const updated = await apiRequest<Book>(`/api/books/${bookId}/cover`, {
            method: 'POST',
            body: form,
          });
          setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
          pushToast('Uploaded cover & matched spine colors', 'sage');
          return;
        } catch {
          // fall back to local FileReader below
        }
      }

      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      });
      if (!dataUrl) return;
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId ? { ...b, coverMode: 'custom', customCoverUrl: dataUrl } : b
        )
      );
      pushToast('Uploaded cover & matched spine colors', 'sage');
    },
    [backendConnected, pushToast]
  );

  const fetchPublisherCover = useCallback(
    async (bookId: string) => {
      setBooks((prev) =>
        prev.map((b) => (b.id === bookId ? { ...b, coverMode: 'publisher' } : b))
      );
      if (backendConnected) {
        try {
          const updated = await apiRequest<Book>(`/api/books/${bookId}/fetch-cover`, {
            method: 'POST',
          });
          setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
        } catch {
          // ignore
        }
      }
    },
    [backendConnected]
  );

  const queueBookForReprint = useCallback(
    (bookId: string) => {
      setSelectedPrintIds((prev) => (prev.includes(bookId) ? prev : [bookId, ...prev]));
      const book = books.find((b) => b.id === bookId);
      if (book) {
        pushToast(`Queued "${book.title}" for reprint`);
      }
    },
    [books, pushToast]
  );

  const claimNfcTag = useCallback(
    async (tagId: string, bookId: string) => {
      const cleanTag = tagId.replace(/^#/, '');
      if (backendConnected) {
        await apiNfcAdapter.claimTag(cleanTag, bookId);
      } else {
        await mockNfcAdapter.claimTag(cleanTag, bookId);
      }

      const nextBindings = { ...nfcBindings, [cleanTag]: bookId };
      setNfcBindings(nextBindings);
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId
            ? {
                ...b,
                status: 'shelved',
                nfcTagId: cleanTag,
                shelfLocation: `${b.finishYear} Top Ledge`,
              }
            : b
        )
      );
      setSelectedPrintIds((prev) => prev.filter((id) => id !== bookId));
      setAdminConfig((prev) => ({
        ...prev,
        nfcPoolPaired: Object.keys(nextBindings).length,
      }));
      const targetBook = books.find((b) => b.id === bookId);
      pushToast(
        `Paired Tag #${cleanTag} to "${targetBook?.title ?? 'book'}" — now shelved!`,
        'sage'
      );
    },
    [backendConnected, books, nfcBindings, pushToast]
  );

  const refreshPrinters = useCallback(
    async (force = true) => {
      if (!backendConnected) return;
      try {
        const [latestPrinters, latestPlates] = await Promise.all([
          apiBambuAdapter.getPrinters(force),
          apiBambuAdapter.listPlates(),
        ]);
        setPrinters(latestPrinters);
        setUploadedPlates(latestPlates);
      } catch {
        // ignore transient refresh failure
      }
    },
    [backendConnected]
  );

  const uploadRestockPlate = useCallback(
    async (formData: FormData) => {
      const saved = await apiBambuAdapter.uploadPlate(formData);
      await refreshPrinters(false);
      pushToast(
        `Saved "${saved.title}" (${saved.nozzleDiameter}mm ${saved.filamentType})`,
        'sage'
      );
      return saved;
    },
    [pushToast, refreshPrinters]
  );

  const deleteRestockPlate = useCallback(
    async (plateId: string) => {
      await apiBambuAdapter.deletePlate(plateId);
      await refreshPrinters(false);
      pushToast('Removed sliced plate');
    },
    [pushToast, refreshPrinters]
  );

  const startRestock = useCallback(
    async (
      printerId: BambuPrinterId,
      plateId: string,
      options?: { amsTrayIndex?: number; uploadedPlateId?: string }
    ) => {
      if (backendConnected) {
        try {
          await apiBambuAdapter.startRestockPlate(printerId, plateId, true, options);
          const latest = await apiBambuAdapter.getPrinters(true);
          setPrinters(latest);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not start 3D print job';
          pushToast(msg);
          throw err;
        }
      } else {
        await mockBambuAdapter.startRestockPlate(printerId, plateId, true, options);
        const plate = RESTOCK_PLATES.find((p) => p.id === plateId);
        setPrinters((prev) =>
          prev.map((p) =>
            p.id === printerId
              ? {
                  ...p,
                  status: 'printing',
                  statusLabel: 'Printing • 8%',
                  activePlateTitle: plate?.title ?? 'Restock Plate',
                  progressPercent: 8,
                  etaMinutes: 300,
                }
              : p
          )
        );
      }

      const plate = RESTOCK_PLATES.find((p) => p.id === plateId);
      const targetPrinter = printers.find((p) => p.id === printerId);
      pushToast(
        `Started "${plate?.title ?? 'Blanks'}" on ${targetPrinter?.name ?? printerId}`,
        'sage'
      );
    },
    [backendConnected, printers, pushToast]
  );

  const finishActivePrintNow = useCallback(
    async (printerId: BambuPrinterId) => {
      if (backendConnected) {
        try {
          const latest = await apiRequest<BambuPrinterState[]>(
            `/api/workshop/printers/${printerId}/finish-demo`,
            { method: 'POST' }
          );
          setPrinters(latest);
          pushToast('Restock blanks finished — ready to add to jar!', 'sage');
          return;
        } catch {
          // fall back
        }
      }

      setPrinters((prev) =>
        prev.map((p) =>
          p.id === printerId
            ? {
                ...p,
                status: 'ready',
                statusLabel: `${p.id === 'a1-mini' ? 'A1 Mini' : 'P1S'} is ready`,
                progressPercent: undefined,
                activePlateTitle: undefined,
                etaMinutes: undefined,
              }
            : p
        )
      );
      pushToast('Restock blanks finished — ready to add to jar!', 'sage');
    },
    [backendConnected, pushToast]
  );

  const togglePrinterOfflineMock = useCallback(
    async (printerId: BambuPrinterId) => {
      if (backendConnected) {
        try {
          const latest = await apiRequest<BambuPrinterState[]>(
            `/api/workshop/printers/${printerId}/toggle-offline-demo`,
            { method: 'POST' }
          );
          setPrinters(latest);
          return;
        } catch {
          // fall back
        }
      }
      setPrinters((prev) =>
        prev.map((p) => {
          if (p.id !== printerId) return p;
          const nextOffline = p.status !== 'offline';
          return {
            ...p,
            status: nextOffline ? 'offline' : 'ready',
            statusLabel: nextOffline
              ? `${p.id === 'a1-mini' ? 'A1 Mini' : 'P1S'} is offline`
              : `${p.id === 'a1-mini' ? 'A1 Mini' : 'P1S'} is ready`,
            progressPercent: undefined,
            activePlateTitle: undefined,
            etaMinutes: undefined,
          };
        })
      );
    },
    [backendConnected]
  );

  const refreshBooks = useCallback(async () => {
    if (!backendConnected) return;
    try {
      const apiBooks = await apiRequest<Book[]>('/api/books');
      setBooks(apiBooks);
    } catch {
      // ignore
    }
  }, [backendConnected]);

  const startBulkCoverFetch = useCallback(async () => {
    if (!backendConnected) {
      pushToast('Connect the FastAPI backend to download publisher covers');
      return;
    }
    const status = await apiRequest<CoverFetchStatus>('/api/books/fetch-missing-covers', {
      method: 'POST',
    });
    setCoverFetchStatus(status);
    await refreshBooks();
    if (status.total === 0) {
      pushToast('All covers synced from cache', 'sage');
    } else {
      pushToast(`Fetching real covers for ${status.total} books...`, 'sage');
    }
  }, [backendConnected, pushToast, refreshBooks]);

  useEffect(() => {
    if (!backendConnected || !coverFetchStatus.running) return;
    const timer = window.setInterval(async () => {
      try {
        const status = await apiRequest<CoverFetchStatus>('/api/books/cover-fetch-status');
        setCoverFetchStatus(status);
        await refreshBooks();
        if (!status.running) {
          pushToast(`Found ${status.found} publisher covers & matched spines`, 'sage');
        }
      } catch {
        // ignore transient poll error
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [backendConnected, coverFetchStatus.running, pushToast, refreshBooks]);

  const bulkUpdateBookStatus = useCallback(
    async (bookIds: string[], status: 'queued' | 'printed' | 'shelved') => {
      if (bookIds.length === 0) return;
      setBooks((prev) =>
        prev.map((b) => (bookIds.includes(b.id) ? { ...b, status } : b))
      );
      if (backendConnected) {
        try {
          await apiRequest('/api/books/bulk-status', {
            method: 'POST',
            body: JSON.stringify({ bookIds, status }),
          });
        } catch {
          // ignore
        }
      }
    },
    [backendConnected]
  );

  const importBooksFromDrafts = useCallback(
    async (drafts: BookDraft[], destination: 'queued' | 'shelved' = 'queued') => {
      if (drafts.length === 0) {
        pushToast('No new books to import — all titles already on shelf');
        return;
      }

      if (backendConnected) {
        try {
          const res = await apiRequest<{ added: number; books: Book[] }>(
            '/api/intake/goodreads-csv/import',
            {
              method: 'POST',
              body: JSON.stringify({ drafts, destination }),
            }
          );
          setBooks((prev) => [...res.books, ...prev]);
          // Start polling cover fetch status right away
          const status = await apiRequest<CoverFetchStatus>('/api/books/cover-fetch-status');
          setCoverFetchStatus(status);
          pushToast(
            destination === 'shelved'
              ? `Archived ${res.added} book${res.added === 1 ? '' : 's'} to your shelf (fetching covers...)`
              : `Imported ${res.added} book${res.added === 1 ? '' : 's'} into To Print (fetching covers...)`,
            'sage'
          );
          return;
        } catch {
          // fall back
        }
      }

      const created: Book[] = drafts.map((d, idx) => {
        const finishDate = d.finishDate || '2026-11-20';
        const finishYear = parseInt(finishDate.slice(0, 4), 10) || 2026;
        return {
          id: `bk-imp-${Date.now().toString().slice(-4)}-${idx}`,
          title: d.title,
          author: d.author,
          pageCount: d.pageCount,
          thicknessTier: inferThicknessTier(d.pageCount),
          spineStyle: 'classic-serif',
          spineColor: d.paletteSwatches[0],
          paletteSwatches: d.paletteSwatches,
          coverAccent: d.coverAccent,
          coverPattern: d.coverPattern,
          coverMode: 'publisher',
          publisherCoverUrl: d.isbn
            ? `https://covers.openlibrary.org/b/isbn/${d.isbn}-L.jpg?default=false`
            : undefined,
          status: destination,
          rating: d.rating ?? 4.5,
          finishDate,
          finishYear,
          isKindleUnlimited: d.isKindleUnlimited,
          genre: d.genre,
          isbn: d.isbn,
          goodreadsUrl: d.goodreadsUrl,
          goodreadsReview: d.goodreadsReview ?? '',
          quotes: [],
          shelfLocation: destination === 'shelved' ? `${finishYear} Archive Ledge` : 'Print Queue',
          shelfOrder: books.length + idx + 1,
        };
      });
      setBooks((prev) => [...created, ...prev]);
      pushToast(
        destination === 'shelved'
          ? `Archived ${created.length} book${created.length === 1 ? '' : 's'} to your shelf`
          : `Imported ${created.length} book${created.length === 1 ? '' : 's'} into To Print`,
        'sage'
      );
    },
    [backendConnected, books.length, pushToast]
  );

  const updateAdminConfig = useCallback(
    async (patch: Partial<AdminConfig>) => {
      const next = { ...adminConfig, ...patch };
      setAdminConfig(next);
      if (backendConnected) {
        try {
          const saved = await apiRequest<AdminConfig>('/api/workshop/config', {
            method: 'PUT',
            body: JSON.stringify(next),
          });
          setAdminConfig(saved);
          if ('configured3dPrinters' in patch) {
            const latestPrinters = await apiBambuAdapter.getPrinters();
            setPrinters(latestPrinters);
            if (latestPrinters.length > 0 && !latestPrinters.some((p) => p.id === selectedPrinterId)) {
              setSelectedPrinterId(latestPrinters[0].id);
            }
          }
        } catch {
          // keep local state
        }
      }
    },
    [adminConfig, backendConnected, selectedPrinterId]
  );

  const resetLibrary = useCallback(
    async (mode: 'empty' | 'starter') => {
      if (backendConnected) {
        await apiRequest<{ ok: boolean; mode: string; bookCount: number }>(
          '/api/workshop/reset-library',
          {
            method: 'POST',
            body: JSON.stringify({ mode }),
          }
        );
        const [apiBooks, slotsRes, bindings, apiCfg] = await Promise.all([
          apiRequest<Book[]>('/api/books'),
          apiRequest<{ usedSlots: number[]; mode: SheetMode }>('/api/print/slots'),
          apiRequest<Record<string, string>>('/api/nfc'),
          apiRequest<AdminConfig>('/api/workshop/config'),
        ]);
        setBooks(apiBooks);
        setUsedSlots(slotsRes.usedSlots);
        setNfcBindings(bindings);
        setAdminConfig(apiCfg);
      } else {
        setBooks(mode === 'starter' ? SEED_BOOKS : []);
        setUsedSlots([]);
        setNfcBindings(mode === 'starter' ? INITIAL_NFC_BINDINGS : {});
      }

      setSelectedPrintIds([]);
      setCheckedBookIds([]);
      setPendingPrintSheet(null);
      setPrintError(null);
      setRecoveryBookmark(null);
      clearNfcCraftLog();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(CRAFT_STEP_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      setCraftStep(1);
      setCraftPeekIndex(0);
      setCraftCompletedSessionCount(0);
      pushToast(
        mode === 'empty'
          ? 'Cleared library & print history (printer settings kept)'
          : 'Loaded 16 sample starter books',
        'sage'
      );
    },
    [backendConnected, pushToast]
  );

  const setBookSizeMode = useCallback(
    async (mode: BookSizeMode) => {
      await updateAdminConfig({ bookSizeMode: mode });
      pushToast(
        mode === 'standard-only'
          ? 'Switched to Same Size (Regular blanks)'
          : 'Switched to Assorted Sizes (Thin / Regular / Thick)',
        'sage'
      );
    },
    [pushToast, updateAdminConfig]
  );

  const setNfcEnabled = useCallback(
    async (enabled: boolean) => {
      await updateAdminConfig({ nfcEnabled: enabled });
      await refreshPrinters(false);
      pushToast(
        enabled
          ? 'NFC Tag Pairing enabled — new prints wait for tap-to-shelve'
          : 'NFC Tag Pairing off — all shelf spines shown in full color',
        'sage'
      );
    },
    [pushToast, refreshPrinters, updateAdminConfig]
  );

  const setDefaultBackCoverStyle = useCallback(
    async (style: BackCoverStyle) => {
      await updateAdminConfig({ defaultBackCoverStyle: style });
      const label =
        style === 'bookplate' ? 'Bookplate' : style === 'minimal' ? 'Minimal' : 'Quote / Blurb';
      pushToast(`Default back cover style set to ${label}`, 'sage');
    },
    [pushToast, updateAdminConfig]
  );

  const setWrapBleedMm = useCallback(
    async (mm: WrapBleedMm) => {
      await updateAdminConfig({ wrapBleedMm: mm, wrapBleedEnabled: mm > 0 });
      const msg =
        mm === 0
          ? 'Wrap PDF set to Exact 0 mm Trim (no bleed)'
          : mm === 0.75
            ? 'Wrap PDF set to Gentle 0.75 mm Bleed'
            : 'Wrap PDF set to Full 1.5 mm Die-Cut Bleed';
      pushToast(msg, 'sage');
    },
    [pushToast, updateAdminConfig]
  );

  const setWrapBleedEnabled = useCallback(
    async (enabled: boolean) => {
      await setWrapBleedMm(enabled ? 1.5 : 0);
    },
    [setWrapBleedMm]
  );

  const setPrintQuality = useCallback(
    async (quality: PrintQuality) => {
      await updateAdminConfig({ printQuality: quality });
      pushToast(
        quality === 'best'
          ? 'Print quality set to Best / Photo'
          : 'Print quality set to Normal (Faster)',
        'sage'
      );
    },
    [pushToast, updateAdminConfig]
  );

  const setLabelFinish = useCallback(
    async (finish: LabelFinish) => {
      await updateAdminConfig({ labelFinish: finish });
      const label =
        finish === 'matte'
          ? 'Matte Label'
          : finish === 'glossy'
            ? 'Glossy Label'
            : 'Use Loaded Tray (Safe)';
      pushToast(`Label finish set to ${label}`, 'sage');
    },
    [pushToast, updateAdminConfig]
  );

  const save3dPrinter = useCallback(
    async (printer: Configured3dPrinter) => {
      const existing = adminConfig.configured3dPrinters ?? [];
      const exists = existing.some((p) => p.id === printer.id);
      const nextList = exists
        ? existing.map((p) => (p.id === printer.id ? printer : p))
        : [...existing, printer];
      const legacyPatch: Partial<AdminConfig> =
        printer.model === 'a1-mini'
          ? {
              a1MiniIp: printer.ip,
              a1MiniAccessCode: printer.accessCode,
              a1MiniSerial: printer.serial,
            }
          : {
              p1sIp: printer.ip,
              p1sAccessCode: printer.accessCode,
              p1sSerial: printer.serial,
            };
      await updateAdminConfig({
        ...legacyPatch,
        configured3dPrinters: nextList,
      });
      await refreshPrinters(true);
      pushToast(`Saved ${printer.name}`, 'sage');
    },
    [adminConfig.configured3dPrinters, pushToast, refreshPrinters, updateAdminConfig]
  );

  const remove3dPrinter = useCallback(
    async (printerId: string) => {
      const existing = adminConfig.configured3dPrinters ?? [];
      const nextList = existing.filter((p) => p.id !== printerId);
      await updateAdminConfig({ configured3dPrinters: nextList });
      await refreshPrinters(false);
      pushToast('Removed 3D printer from Workshop');
    },
    [adminConfig.configured3dPrinters, pushToast, refreshPrinters, updateAdminConfig]
  );

  const removeInkjetPrinter = useCallback(async () => {
    await updateAdminConfig({ cupsPrinterName: '', inkjetIp: '' });
    pushToast('Removed Inkjet printer');
  }, [pushToast, updateAdminConfig]);

  const incrementCraftSessionCount = useCallback(() => {
    setCraftCompletedSessionCount((prev) => prev + 1);
  }, []);

  const triggerDistractionRecovery = useCallback(
    (note?: string) => {
      setRecoveryBookmark((prev) => ({
        active: true,
        step: craftStep,
        savedAt: Date.now(),
        note: note ?? prev?.note,
      }));
    },
    [craftStep]
  );

  const dismissRecoveryBookmark = useCallback(() => {
    setRecoveryBookmark(null);
  }, []);

  const stageSingleBookForCraft = useCallback(
    (bookId: string): CraftLaneStep => {
      const book = books.find((b) => b.id === bookId);
      if (!book) return craftStep;
      const nfcActive = adminConfig.nfcEnabled !== false;
      if (book.status === 'printed' && nfcActive) {
        setCraftStep(4);
        return 4;
      }
      if (book.status !== 'queued') {
        void updateBook(bookId, { status: 'queued', shelfLocation: 'Print Queue' });
      }
      if (!selectedPrintIds.includes(bookId) && selectedPrintIds.length >= openSlotCount) {
        pushToast(`Added "${book.title}" to Waiting — current sheet is full`);
      } else {
        setSelectedPrintIds((prev) =>
          prev.includes(bookId) || prev.length >= openSlotCount ? prev : [...prev, bookId]
        );
      }
      setCraftStep(1);
      return 1;
    },
    [adminConfig.nfcEnabled, books, craftStep, openSlotCount, pushToast, selectedPrintIds, updateBook]
  );

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt && Date.now() - hiddenAt > 60_000) {
          const hasStaged = selectedPrintIds.length > 0;
          const hasPrinted = nfcEnabled && books.some((b) => b.status === 'printed');
          if (hasStaged || hasPrinted) {
            setRecoveryBookmark({
              active: true,
              step: craftStep,
              savedAt: Date.now(),
              note: 'Picked right back up after a short break',
            });
          }
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [books, craftStep, nfcEnabled, selectedPrintIds.length]);

  const value: StudioContextValue = {
    initialLoaded,
    backendConnected,
    books,
    queuedCount,
    openSlotCount,
    selectedYear,
    setSelectedYear,
    lastViewedBookId,
    setLastViewedBookId,
    usedSlots,
    sheetMode,
    setSheetMode,
    selectedPrintIds,
    togglePrintSelection,
    fillOpenSlots,
    selectAllQueuedForPrint,
    clearPrintSelection,
    toggleSlotUsed,
    resetLetterSheet,
    printSelectedBooks,
    confirmPendingPrint,
    dismissPendingPrint,
    clearPrintError,
    pendingPrintSheet,
    printError,
    downloadSheetPreview,
    addBook,
    updateBook,
    deleteBook,
    bulkUpdateBookStatus,
    addQuoteToBook,
    reorderShelfBooks,
    customizeSpine,
    bookSizeMode,
    nfcEnabled,
    defaultBackCoverStyle,
    wrapBleedEnabled,
    wrapBleedMm,
    printQuality,
    labelFinish,
    setBookSizeMode,
    setNfcEnabled,
    setDefaultBackCoverStyle,
    setWrapBleedEnabled,
    setWrapBleedMm,
    setPrintQuality,
    setLabelFinish,
    configured3dPrinters,
    save3dPrinter,
    remove3dPrinter,
    removeInkjetPrinter,
    uploadCoverFile,
    fetchPublisherCover,
    coverFetchStatus,
    startBulkCoverFetch,
    refreshBooks,
    queueBookForReprint,
    nfcBindings,
    claimNfcTag,
    printers,
    uploadedPlates,
    selectedPrinterId,
    setSelectedPrinterId,
    refreshPrinters,
    uploadRestockPlate,
    deleteRestockPlate,
    startRestock,
    finishActivePrintNow,
    togglePrinterOfflineMock,
    importBooksFromDrafts,
    adminConfig,
    updateAdminConfig,
    resetLibrary,
    toasts,
    liveAnnouncement,
    pushToast,
    dismissToast,
    dismissAllToasts,
    checkedBookIds,
    markBookChecked,
    craftStep,
    setCraftStep,
    craftPeekIndex,
    setCraftPeekIndex,
    craftCompletedSessionCount,
    incrementCraftSessionCount,
    recoveryBookmark,
    triggerDistractionRecovery,
    dismissRecoveryBookmark,
    stageSingleBookForCraft,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
