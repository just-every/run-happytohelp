import {macroAttachmentAvailableSql} from '../macros/attachments'

// Both the public message and the file must agree on custody. A residual
// private note link vetoes exposure even if the public pointer is populated.
export const publicFileSql=`m.erased_at IS NULL AND ${macroAttachmentAvailableSql('f')}
    AND NOT EXISTS(SELECT 1 FROM conversation_note_media n WHERE n.media_id=f.id)
    AND NOT EXISTS(SELECT 1 FROM api_note_media n WHERE n.media_id=f.id)
    AND NOT EXISTS(SELECT 1 FROM move_in_attachment_bytes a WHERE a.media_id=f.id AND a.note_id IS NOT NULL)`

export const transcriptFilesSql=`SELECT f.id,f.message_id,f.filename,f.content_type,f.size
 FROM media f JOIN messages m ON m.id=f.message_id AND m.project_id=f.project_id AND m.conversation_id=f.conversation_id
 WHERE ${publicFileSql}`
