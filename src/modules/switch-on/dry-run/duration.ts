/** A length of time in the words both the agent's answer and the owner's page use. */
export function duration(seconds:number){
 if(seconds<60)return `${Math.round(seconds)} s`
 const minutes=Math.round(seconds/60)
 if(minutes<60)return `${minutes} min`
 const hours=Math.floor(minutes/60)
 if(hours<48)return minutes%60?`${hours} h ${minutes%60} min`:`${hours} h`
 return `${Math.round(minutes/1440)} days`
}
