// Env interface

export interface Env {
    ROOM_DO: DurableObjectNamespace;
    SHARE_SECRET: string;
}



// Defining the clients message as a type
export type ClientMessage = 
    | {type: "hello", nickname?: string}
    | {type: "ping"}
    | { type: "score_report"; playerId: string; focusLevel: number }

    
// Defining participants as a type;
export type Participant = { id: string; nickname?: string};

// Determining the game result as a type;
//  - seedHash is the has of the rresdult of the game, proof that no one tampered with the result
export type Result = {
    focusLevel: Record<string, number>;
    winner: string;
    seedHash: string;
};


// Defining the servers message as a type

export type ServerMessage = 
    | {
        type: "snapshot";
        participants: Participant[];
        startedAt?: number;
        revealAt?: number;
        result?: Result;
        serverNow: number;
    }
    | {type: "joined"; participants: Participant[]}
    | {
        type: "started";
        startedAt: number;
        revealAt: number;
        serverNow: number;
    } 
    | ({
        type: "revealed";
        startedAt: number;
        revealAt: number;
        serverNow: number;
        receipt: string;
    } & Result);