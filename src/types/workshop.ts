import type { BackCoverStyle } from './book';
import type { LabelFinish, PrintQuality, WrapBleedMm } from './print';

export type BambuPrinterId = 'a1-mini' | 'p1s';

export type PrinterStatus = 'ready' | 'printing' | 'offline';

export interface AmsTrayInfo {
  trayIndex: number;
  amsId: number;
  slotId: number;
  label: string;
  material: string;
  subBrand: string;
  colorHex: string;
  remainPercent: number;
  isExternal?: boolean;
}

export interface UploadedPlate {
  id: string;
  plateCategory: 'mixed-jar' | 'standard-only' | 'brick-only' | 'custom';
  title: string;
  filename: string;
  plateParam: string;
  printerModel: BambuPrinterId;
  nozzleDiameter: string;
  filamentType: string;
  predictionSeconds: number;
  estHours: string;
  weightGrams: number;
  hasNfcRecess?: boolean;
  uploadedAt: string;
}

export interface PlateReadiness {
  compatible: boolean;
  blockReason: string | null;
  matchedPlateId: string | null;
  matchedPlateFilename: string | null;
  matchedMaterial: string | null;
  matchedNozzle: string | null;
  matchedEstHours: string | null;
  matchedHasNfcRecess?: boolean;
  recommendedTrayIndex: number | null;
  compatibleTrays: AmsTrayInfo[];
}

export interface BambuPrinterState {
  id: BambuPrinterId;
  model?: BambuPrinterId;
  name: string;
  roleLabel: string;
  bedSizeLabel: string;
  status: PrinterStatus;
  statusLabel: string;
  filamentLabel: string;
  nozzleDiameter?: string;
  gcodeState?: string;
  amsTrays?: AmsTrayInfo[];
  telemetryLive?: boolean;
  plateReadiness?: Record<string, PlateReadiness>;
  progressPercent?: number;
  activePlateTitle?: string;
  etaMinutes?: number;
  lastError?: string | null;
}

export interface RestockPlateCount {
  total: number;
  thin: number;
  standard: number;
  brick: number;
  estHours: string;
}

export interface RestockPlate {
  id: string;
  title: string;
  subtitle: string;
  countsByPrinter: Record<BambuPrinterId, RestockPlateCount>;
}

export type BookSizeMode = 'dimensional' | 'standard-only';

export interface Configured3dPrinter {
  id: string;
  model: BambuPrinterId;
  name: string;
  ip: string;
  accessCode: string;
  serial: string;
  filamentLabel?: string;
}

export interface AdminConfig {
  a1MiniIp: string;
  a1MiniAccessCode: string;
  a1MiniSerial: string;
  p1sIp: string;
  p1sAccessCode: string;
  p1sSerial: string;
  cupsPrinterName: string;
  inkjetIp?: string;
  nfcPoolTotal: number;
  nfcPoolPaired: number;
  bookSizeMode: BookSizeMode;
  nfcEnabled: boolean;
  defaultBackCoverStyle: BackCoverStyle;
  wrapBleedEnabled?: boolean;
  wrapBleedMm?: WrapBleedMm;
  printQuality?: PrintQuality;
  labelFinish?: LabelFinish;
  plsTopMarginMm?: number;
  plsLeftMarginMm?: number;
  plsColGapMm?: number;
  plsRowGapMm?: number;
  configured3dPrinters?: Configured3dPrinter[];
}
