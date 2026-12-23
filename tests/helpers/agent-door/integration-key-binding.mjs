import {randomBytes} from 'node:crypto'

/** A sealing key as Setup makes it: 32 random bytes. The verifier's own stand-in seals no connection. */
export default function integrationKey(){return randomBytes(32).toString('base64')}
