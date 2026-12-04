// This disposable import installation must make no outbound requests.
export default function recordOutbound() {
 console.error('OUTBOUND_ATTEMPT')
 return new Response(null,{status:503})
}
