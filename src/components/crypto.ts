// Funtions to hash the methods for cloudflare workers


export async function sha256Hex(s:string)  {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function hmacHex(keyHex: string, msg: string){
    const key = await crypto.subtle.importKey(
        "raw",
        Uint8Array.from(keyHex.match(/.{2}/g)!.map(x => parseInt(x, 16))),
        {name: "HMAC", hash: "SHA-256"},
        false,
        ["sign"]
    );
    const d = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");


    
}
