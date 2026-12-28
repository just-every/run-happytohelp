import {archivePolicy} from './portability-policy.mjs';

// Require the dispatcher's field merge for journal imports. An older dispatcher
// rejects the policy during preflight, before opening the destination.
export default {
 ...archivePolicy,
 contactStops:{
  contacts:['metadata_json.do_not_write'],
  project_settings:['settings_json.ai_reply_stopped','settings_json.ai_reply_mode','settings_json.ai_reply_mode_since'],
 },
};
