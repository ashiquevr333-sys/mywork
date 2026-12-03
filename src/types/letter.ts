export type DateFormatStyle = 'dd-mm-yyyy' | 'dd-month-yyyy' | 'month-dd-yyyy' | 'iso';

export type LetterFontFamily = string;

export type TextAlignment = 'left' | 'center' | 'right' | 'justify';

export type TextDirection = 'ltr' | 'rtl';

export type BorderPreset =
  | 'none'
  | 'all'
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'top-bottom';

export type BulletMarkerStyle =
  | '-'
  | '•'
  | '◦'
  | '▪'
  | '➢'
  | '✓'
  | '◆'
  | '★'
  | '❖'
  | (string & {});

export type NumberingMarkerStyle =
  | 'decimal'
  | 'decimal-paren'
  | 'upper-alpha'
  | 'lower-alpha'
  | 'upper-roman'
  | 'lower-roman';

export type TextEffectPreset = 'none' | 'shadow' | 'glow' | 'outline' | 'emboss';

export type TextCaseMode = 'sentence' | 'lower' | 'upper' | 'title' | 'toggle';

export interface BlockBoxStyle {
  shadingColor?: string;
  borderPreset?: BorderPreset;
  borderColor?: string;
  direction?: TextDirection;
  indentLevel?: number;
  underline?: boolean;
  strikethrough?: boolean;
  subscript?: boolean;
  superscript?: boolean;
  textEffect?: TextEffectPreset;
  highlightColor?: string;
}

export interface LetterBlockStyles {
  refNumber?: BlockBoxStyle;
  date?: BlockBoxStyle;
  recipient?: BlockBoxStyle;
  subjectHeading?: BlockBoxStyle;
  salutation?: BlockBoxStyle;
  bodyContent?: BlockBoxStyle;
  signature?: BlockBoxStyle;
}

export interface PageMargins {
  topMm: number;
  bottomMm: number;
  leftMm: number;
  rightMm: number;
}

export interface LetterheadConfig {
  mode: 'official' | 'custom';
  imageUrl: string;
  fileName: string;
}

export interface SignatureConfig {
  enabled: boolean;
  blockVisible?: boolean;
  rawDataUrl: string | null;
  processedDataUrl: string | null;
  removeWhiteBg: boolean;
  bgThreshold: number;
  signatoryName: string;
  signatoryRole: string;
  closingPhrase: string;
  /** Position inside the A4 sheet as percentage (0-100) from left/top of page */
  xPercent: number;
  yPercent: number;
  widthMm: number;
}

export type SealInkColor = 'navy' | 'royal' | 'crimson' | 'emerald' | 'charcoal';

export interface CustomSealText {
  topArc: string;
  bottomArc: string;
  centerTop: string;
  centerBottom: string;
  inkColor: SealInkColor;
  shape: 'circle' | 'oval';
}

export interface SealConfig {
  enabled: boolean;
  mode: 'generated' | 'uploaded';
  uploadedRawUrl: string | null;
  uploadedProcessedUrl: string | null;
  removeWhiteBg: boolean;
  bgThreshold: number;
  custom: CustomSealText;
  /** Position inside the A4 sheet as percentage (0-100) from left/top of page */
  xPercent: number;
  yPercent: number;
  sizeMm: number;
  rotationDeg: number;
  opacity: number;
}

export type FormatTarget =
  | 'date'
  | 'refNumber'
  | 'subjectHeading'
  | `extra:${string}`
  | 'recipient'
  | 'salutation'
  | 'bodyContent'
  | 'signature';

export interface LetterTypography {
  fontFamily: LetterFontFamily;
  recipientFontFamily: LetterFontFamily;
  headingFontFamily: LetterFontFamily;
  headingFontSizePt: number;
  fontSizePt: number;
  lineHeight: number;
  paragraphSpacing?: number;
  headingAlign: TextAlignment;
  headingUnderline: boolean;
  bodyAlign: TextAlignment;
  dateBold?: boolean;
  dateItalic?: boolean;
  dateAlign?: TextAlignment;
  refBold?: boolean;
  refItalic?: boolean;
  refAlign?: TextAlignment;
  recipientFontSizePt?: number;
  recipientAlign?: TextAlignment;
  recipientLineHeight?: number;
  recipientBold?: boolean;
  recipientItalic?: boolean;
  headingBold?: boolean;
  headingItalic?: boolean;
  headingLineHeight?: number;
  salutationFontFamily?: LetterFontFamily;
  salutationFontSizePt?: number;
  salutationBold?: boolean;
  salutationItalic?: boolean;
  salutationAlign?: TextAlignment;
  bodyBold?: boolean;
  bodyItalic?: boolean;
  dateFontFamily?: LetterFontFamily;
  dateFontSizePt?: number;
  refFontFamily?: LetterFontFamily;
  refFontSizePt?: number;
  signatoryFontFamily?: LetterFontFamily;
  signatoryFontSizePt?: number;
  signatoryAlign?: TextAlignment;
  signatoryLineHeight?: number;
  signatoryBold?: boolean;
  signatoryItalic?: boolean;
}

export interface LetterheadProfile {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  letterhead: LetterheadConfig;
  margins: PageMargins;
  signature: SignatureConfig;
  seal: SealConfig;
}

export interface BlockPosition {
  xPercent: number;
  yPercent: number;
  widthPercent?: number;
}

export interface ExtraHeadingBlock {
  id: string;
  text: string;
  fontFamily: LetterFontFamily;
  fontSizePt: number;
  align: TextAlignment;
  lineHeight?: number;
  underline: boolean;
  bold?: boolean;
  italic?: boolean;
  color: string;
  position: BlockPosition;
  boxStyle?: BlockBoxStyle;
}

export interface LetterBlocksLayout {
  refNumber: BlockPosition;
  date: BlockPosition;
  recipient: BlockPosition;
  subjectHeading: BlockPosition;
  bodyContent: BlockPosition;
  bodyPages?: Record<number, BlockPosition>;
}

export interface LetterColors {
  refNumber: string;
  date: string;
  recipient: string;
  subjectHeading: string;
  salutation?: string;
  bodyContent: string;
  signatory?: string;
}

export interface LetterDocument {
  id: string;
  templateId: string;
  letterheadProfileId?: string;
  dateIso: string;
  dateFormat: DateFormatStyle;
  showDate: boolean;
  showDatePrefix?: boolean;
  refNumber: string;
  showRefNumber: boolean;
  showRefPrefix?: boolean;
  recipientBlock: string;
  subjectHeading: string;
  extraHeadings?: ExtraHeadingBlock[];
  salutation: string;
  bodyContent: string;
  typography: LetterTypography;
  colors?: LetterColors;
  layout?: LetterBlocksLayout;
  blockStyles?: LetterBlockStyles;
  margins: PageMargins;
  letterhead: LetterheadConfig;
  repeatLetterheadOnAllPages?: boolean;
  signature: SignatureConfig;
  seal: SealConfig;
}

export interface LetterTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  refNumber: string;
  recipientBlock: string;
  subjectHeading: string;
  salutation: string;
  bodyContent: string;
  closingPhrase: string;
  signatoryName: string;
  signatoryRole: string;
  headingAlign: TextAlignment;
  headingUnderline: boolean;
}

export interface SavedLetterRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  document: LetterDocument;
}
