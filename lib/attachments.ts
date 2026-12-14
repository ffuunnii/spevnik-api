/** Recordings and music sheets are both "files attached to a song", stored the same way. */
export const ATTACHMENTS = {
  recording: {
    table: 'recordings',
    orderColumn: 'recording_order',
    extensions: ['.mp3', '.m4a', '.mp4', '.aac', '.ogg', '.wav'],
  },
  sheet: {
    table: 'sheets',
    orderColumn: 'sheet_order',
    extensions: ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png'],
  },
} as const;

export type AttachmentKind = keyof typeof ATTACHMENTS;

export function isAttachmentKind(value: unknown): value is AttachmentKind {
  return typeof value === 'string' && value in ATTACHMENTS;
}

/** Vercel rejects request bodies above 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;
