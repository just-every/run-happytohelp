import {deflateRawSync,crc32} from 'node:zlib'

// The field layout emitted by Info-ZIP 3.0, with synthetic timestamps and IDs.
const unixIds=Buffer.from('75780b000104010000000402000000','hex')
const localExtras=Buffer.concat([Buffer.from('55540900030000926500009265','hex'),unixIds])
const centralExtras=Buffer.concat([Buffer.from('555405000300009265','hex'),unixIds])
const noExtras=Buffer.alloc(0)

export function zip(entries,{infoZipMetadata=false}={}){
 const locals=[],directory=[]
 const localExtra=infoZipMetadata?localExtras:noExtras,centralExtra=infoZipMetadata?centralExtras:noExtras
 let offset=0
 for(const entry of entries){
  const name=Buffer.from(entry.name),plain=Buffer.from(entry.body),compressed=deflateRawSync(plain),crc=crc32(plain)
  const header=Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50,0)
  header.writeUInt16LE(20,4)
  header.writeUInt16LE(8,8)
  header.writeUInt32LE(crc,14)
  header.writeUInt32LE(compressed.length,18)
  header.writeUInt32LE(plain.length,22)
  header.writeUInt16LE(name.length,26)
  header.writeUInt16LE(localExtra.length,28)
  locals.push(header,name,localExtra,compressed)

  const central=Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50,0)
  central.writeUInt16LE(20,4)
  central.writeUInt16LE(20,6)
  central.writeUInt16LE(8,10)
  central.writeUInt32LE(crc,16)
  central.writeUInt32LE(compressed.length,20)
  central.writeUInt32LE(plain.length,24)
  central.writeUInt16LE(name.length,28)
  central.writeUInt16LE(centralExtra.length,30)
  central.writeUInt32LE(offset,42)
  directory.push(central,name,centralExtra)
  offset+=header.length+name.length+localExtra.length+compressed.length
 }
 const central=Buffer.concat(directory),footer=Buffer.alloc(22)
 footer.writeUInt32LE(0x06054b50,0)
 footer.writeUInt16LE(entries.length,8)
 footer.writeUInt16LE(entries.length,10)
 footer.writeUInt32LE(central.length,12)
 footer.writeUInt32LE(offset,16)
 return Buffer.concat([...locals,central,footer])
}
