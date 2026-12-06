export function asset(path:string):string {const offline=(window as unknown as {__ART__?:Record<string,string>}).__ART__;return offline?.[path]||`./assets/${path}`;}
