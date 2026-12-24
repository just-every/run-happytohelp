export const PRESS_PATH='/api/rer/native-approval-press'
export const ownerSponsorPath='/api/rer/agent-sponsor-binding'
export const isAgentPath=(path:string)=>path==='/mcp'||path==='/agents'||path.startsWith('/agents/')||path==='/api/rer/agent-decisions'||path==='/api/rer/native-approval-read'||path===PRESS_PATH||path==='/api/rer/standing-approvals-read'||path==='/api/rer/agent-policy'||path==='/api/rer/business-settings'||path==='/api/rer/agent-grants'||path===ownerSponsorPath||path.startsWith('/.well-known/oauth-protected-resource')
