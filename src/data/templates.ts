import type { LetterDocument, LetterTemplate } from '../types/letter';
import { getTodayIsoDate } from '../utils/letterLayout';

export const OFFICIAL_LETTERHEAD_URL = './assets/zeeque-letterhead.png';

export const LETTER_TEMPLATES: LetterTemplate[] = [
  {
    id: 'parent-circular',
    name: 'Parent Circular',
    category: 'Circular',
    description: 'General announcement or event notice for parents and guardians.',
    refNumber: 'ZQ/CIR/2026/104',
    recipientBlock: 'To,\nAll Parents & Guardians,\nZeeQue Preschool Network',
    subjectHeading: 'CIRCULAR: ANNUAL SPORTS & CULTURAL DAY 2026',
    salutation: 'Dear Parents,',
    bodyContent: `Warm greetings from ZeeQue Preschool Network!

We are delighted to inform you that our **Annual Sports & Cultural Day 2026** will be held on **Saturday, 19 December 2026** from **9:30 AM to 1:00 PM** at the Zahra Park Campus Ground, Koduvally.

Please take note of the following instructions for your child's participation:
- Students should arrive at school by **8:45 AM** in neat school uniform.
- Kindly send a labeled water bottle and light snacks with your child.
- Parents are requested to be seated in the auditorium by **9:15 AM**.

Your presence and encouragement mean a great deal to our young learners. We look forward to welcoming your family for a joyful morning.`,
    closingPhrase: 'Warm regards,',
    signatoryName: 'Principal',
    signatoryRole: 'ZeeQue Preschool Network, Head Quarters',
    headingAlign: 'left',
    headingUnderline: true,
  },
  {
    id: 'bonafide-certificate',
    name: 'Bonafide Certificate',
    category: 'Certificate',
    description: 'Official student enrollment verification letter.',
    refNumber: 'ZQ/BON/2026/082',
    recipientBlock: '',
    subjectHeading: 'TO WHOMSOEVER IT MAY CONCERN',
    salutation: '',
    bodyContent: `This is to certify that **Master / Miss [Student Full Name]**, son/daughter of **Mr. / Mrs. [Parent Name]**, residing at **[Residential Address]**, is a bonafide student of **ZeeQue Preschool Network, Koduvally**, studying in **UKG (Batch 2026–2027)** bearing Admission No. **ZQ-2026-0412**.

As per our school admission register, the student's date of birth is **[DD Month YYYY]**. Their conduct and attendance record during the current academic year have been **satisfactory**.

This certificate is issued upon the request of the parent for **[Purpose, e.g., Passport / Bank Account / Travel]** purposes.`,
    closingPhrase: 'Issued with official seal,',
    signatoryName: 'Authorized Signatory',
    signatoryRole: 'ZeeQue Preschool Network, Head Quarters',
    headingAlign: 'center',
    headingUnderline: true,
  },
  {
    id: 'fee-reminder',
    name: 'Fee Reminder Notice',
    category: 'Accounts',
    description: 'Polite term fee payment reminder for guardians.',
    refNumber: 'ZQ/ACC/2026/219',
    recipientBlock: 'To,\nThe Parent / Guardian of [Student Name],\nClass: [LKG / UKG]',
    subjectHeading: 'REMINDER: SECOND TERM TUITION FEE PAYMENT',
    salutation: 'Dear Sir / Madam,',
    bodyContent: `This is a gentle reminder regarding the **Second Term Tuition Fee** for the academic year **2026–2027**, which falls due on **10 December 2026**.

Kindly verify the payment details below:
1. Tuition & Activity Fee: **Rs. [Amount]**
2. Last Date Without Late Fee: **10 December 2026**
3. Payment Modes: School Office Cash Desk / Official UPI / Bank Transfer

If you have already remitted the fee, please ignore this notice and share the receipt number with the school office for our records.`,
    closingPhrase: 'Thanking you,',
    signatoryName: 'Accounts Administrator',
    signatoryRole: 'ZeeQue Preschool Network, Koduvally',
    headingAlign: 'left',
    headingUnderline: true,
  },
  {
    id: 'admission-welcome',
    name: 'Admission Confirmation',
    category: 'Admissions',
    description: 'Formal seat confirmation and orientation schedule.',
    refNumber: 'ZQ/ADM/2026/056',
    recipientBlock: 'To,\nMr. / Mrs. [Parent Name],\n[Address Line]',
    subjectHeading: 'CONFIRMATION OF ADMISSION — ACADEMIC YEAR 2026–27',
    salutation: 'Dear Parent,',
    bodyContent: `Congratulations! We are pleased to confirm the admission of your ward, **[Child Full Name]**, to **[Playgroup / LKG / UKG]** at **ZeeQue Preschool Network** for the academic year **2026–2027**.

Please complete the remaining onboarding formalities on or before **15 December 2026**:
- Submit two passport-size photographs of the child and a copy of the birth certificate.
- Collect the uniform kit and activity books from the Head Quarters office between **9:30 AM and 3:30 PM**.

We are honored to partner with your family in shaping your child's foundational learning journey.`,
    closingPhrase: 'Yours sincerely,',
    signatoryName: 'Admissions Coordinator',
    signatoryRole: 'ZeeQue Preschool Network, Head Quarters',
    headingAlign: 'left',
    headingUnderline: true,
  },
  {
    id: 'blank-letter',
    name: 'Blank Official Letter',
    category: 'Blank',
    description: 'Clean letterhead ready for custom correspondence.',
    refNumber: 'ZQ/HQ/2026/',
    recipientBlock: 'To,\n[Recipient Name / Designation],\n[Organization / Address]',
    subjectHeading: 'SUBJECT: [ENTER LETTER HEADING HERE]',
    salutation: 'Dear Sir / Madam,',
    bodyContent: `Write your letter content here.

You can use **bold text** for emphasis, *italic text* for notes, or start a line with "- " for clean bullet points.`,
    closingPhrase: 'Yours faithfully,',
    signatoryName: 'Principal',
    signatoryRole: 'ZeeQue Preschool Network',
    headingAlign: 'left',
    headingUnderline: true,
  },
];

export function createInitialDocument(templateId = 'parent-circular'): LetterDocument {
  const tpl = LETTER_TEMPLATES.find((t) => t.id === templateId) ?? LETTER_TEMPLATES[0];

  return {
    id: 'active-letter',
    templateId: tpl.id,
    letterheadProfileId: 'lh-official-1',
    dateIso: getTodayIsoDate(),
    dateFormat: 'dd-month-yyyy',
    showDate: true,
    refNumber: tpl.refNumber,
    showRefNumber: true,
    recipientBlock: tpl.recipientBlock,
    subjectHeading: tpl.subjectHeading,
    extraHeadings: [],
    salutation: tpl.salutation,
    bodyContent: tpl.bodyContent,
    typography: {
      fontFamily: 'Plus Jakarta Sans',
      recipientFontFamily: 'Plus Jakarta Sans',
      headingFontFamily: 'Plus Jakarta Sans',
      headingFontSizePt: 12,
      fontSizePt: 11,
      lineHeight: 1.6,
      headingAlign: tpl.headingAlign,
      headingUnderline: tpl.headingUnderline,
      bodyAlign: 'left',
    },
    margins: {
      topMm: 46,
      bottomMm: 38,
      leftMm: 20,
      rightMm: 20,
    },
    letterhead: {
      mode: 'official',
      imageUrl: OFFICIAL_LETTERHEAD_URL,
      fileName: 'ZeeQue Preschool Network Official Letterhead.pdf',
    },
    signature: {
      enabled: true,
      rawDataUrl: null,
      processedDataUrl: null,
      removeWhiteBg: true,
      bgThreshold: 220,
      signatoryName: tpl.signatoryName,
      signatoryRole: tpl.signatoryRole,
      closingPhrase: tpl.closingPhrase,
      xPercent: 74,
      yPercent: 76,
      widthMm: 38,
    },
    seal: {
      enabled: true,
      mode: 'generated',
      uploadedRawUrl: null,
      uploadedProcessedUrl: null,
      removeWhiteBg: true,
      bgThreshold: 215,
      custom: {
        topArc: 'ZEEQUE PRESCHOOL NETWORK',
        bottomArc: 'KODUVALLY · KOZHIKODE',
        centerTop: 'PRINCIPAL',
        centerBottom: 'OFFICIAL SEAL',
        inkColor: 'navy',
        shape: 'circle',
      },
      xPercent: 46,
      yPercent: 78,
      sizeMm: 34,
      rotationDeg: -8,
      opacity: 0.88,
    },
  };
}
