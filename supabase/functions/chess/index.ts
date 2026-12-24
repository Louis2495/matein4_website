import { timeControls } from "../../../src/lib/timeControls.ts";
declare const EdgeRuntime: {waitUntil(task:Promise<unknown>):void};
import { runQueueTimer } from "./queue-timer.ts";
import { teamComputerMove } from "./team-engine.ts";
import {onlineEngine} from "./engine.ts";
import {freshOnline,applyOnline,onlineVariantIds,specialVariants} from "../../../src/lib/onlineVariants.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { Chess } from "npm:chess.js@1.4.0";
import { clampTeamComputerRating, queueBotThinkMs } from "../../../src/lib/teamComputer.ts";
import {
  newSpecial,
  specialApply,
  type SpecialState,
} from "../../../src/lib/specialRules.ts";
const url = Deno.env.get("SUPABASE_URL")!,
  key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(url, key, { auth: { persistSession: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "7200",
};
function wireRoom(data:any){
 if(!data?.state || !data?.id || specialVariants.includes(data.variant))return data;
 const compact=(position:any)=>({...position,positions:position.positions?.length>1?[position.positions[0],position.fen]:position.positions});
 return {...data,state:{...compact(data.state),...(data.state.partner?{partner:compact(data.state.partner)}:{})}};
}
function json(data: unknown, status = 200, timing?: string) {
  return new Response(JSON.stringify(wireRoom(data)), {
    status,
    headers: { ...cors, "Content-Type": "application/json",
      ...(timing ? { "Server-Timing": timing, "Timing-Allow-Origin": "*" } : {}),
    },
  });
}
type Member = { id: string; team: "w" | "b" | null; board?:number };
async function fresh(variant: string, count = 2) {
  if(!["chess",...specialVariants].includes(variant))return {...freshOnline(await onlineEngine(),variant),gameKey:crypto.randomUUID()};
  return variant === "chess"
    ? {
        fen: new Chess().fen(),
        positions: [new Chess().fen()],
        moves: [],
        notation: [],
        result: "*",
        gameKey: crypto.randomUUID(),
      }
    : {
        ...newSpecial(variant as SpecialState["variant"], count),
        gameKey: crypto.randomUUID(),
      };
}
function standardApply(state: any, move: string) {
  // Both FEN and history come from room_for_action, never the move request.
  const c = new Chess(state.fen);
  const played = c.move(move);
  if (!played) throw Error("Illegal move.");
  const fen = c.fen();
  // A single FEN retains the fifty-move counter but not repetition history.
  // Match placement, turn, castling rights and legal en passant targets.
  const key = fen.split(" ", 4).join(" ") + " ";
  let prior = 0;
  for (let i = state.positions.length - 2; i >= 0 && prior < 2; i -= 2) {
    if (state.positions[i].startsWith(key)) prior++;
  }
  return {
    ...state,
    fen,
    moves: [...state.moves, played.from + played.to + (played.promotion || "")],
    positions: [...state.positions, fen],
    notation: [...state.notation, played.san],
    result: c.isCheckmate()
      ? c.turn() === "w"
        ? "0-1"
        : "1-0"
      : prior >= 2 || c.isDraw()
        ? "1/2-1/2"
        : "*",
  };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const receivedAt=Date.now();
    const started = performance.now();
    if (Number(req.headers.get("content-length") || 0) > 100000)
      throw Error("Request too large.");
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in to play online." }, 401);
    const {data:verified,error:authError}=await db.auth.getClaims(token);
    const uid=verified?.claims?.sub;
    if(authError || !uid || verified?.claims?.role!=="authenticated")return json({error:"Sign in to play online."},401);
    const body=await req.json();
    if (body.action === "delete_account") {
      if (body.confirm !== true) return json({ error: "Confirm account deletion first." }, 400);
      const { data, error: userError } = await db.auth.getUser(token);
      if (userError || data.user?.id !== uid)
        return json({ error: "Sign in again to delete your account." }, 401);
      const { error } = await db.auth.admin.deleteUser(uid);
      if (error) {
        console.error("Account deletion failed", error.code, error.status);
        return json({ error: "Your account could not be deleted. Please try again." }, 500);
      }
      return json({ deleted: true });
    }
    let action=body.action;
    const finishing=action==="finish";
    if (action === "invite_teammates") {
      const {data,error}=await db.rpc("invite_team_friends",{p_room:body.room,p_actor:uid,p_friends:body.friends});
      if(error)throw error;
      return json({sent:data});
    }
    if (action === "create") {
      const {data:active}=await db.rpc("active_online_account",{p_actor:uid});
      if(active!==true)return json({error:"Account unavailable."},403);
      if (!["standard", "throne", "vote", "team"].includes(body.mode))
        throw Error("Unknown game mode.");
      if (body.mode === "vote") {
        const {data,error}=await db.rpc("enter_vote_chess",{p_actor:uid,p_room:null,p_initial:await fresh("chess")});
        if(error)throw error;
        return json(data);
      }
      const { count } = await db
        .from("rooms")
        .select("id", { count: "exact", head: true })
        .eq("host", uid)
        .gt("created_at", new Date(Date.now() - 3600000).toISOString());
      if ((count || 0) >= 120)
        throw Error("Too many new games. Please try again later.");
      const variant =
        onlineVariantIds.includes(body.variant) ? body.variant : "chess";
      if(body.variant && !onlineVariantIds.includes(body.variant))throw Error("Unknown variant.");
      if (body.bot && variant !== "chess")
        throw Error("Online team bots currently use standard chess.");
      const increment = body.incrementSeconds ?? 0;
      const timed = body.mode === "standard" && variant === "chess" && body.timeControlSeconds !== undefined;
      if (timed ? !timeControls.some(clock => clock.seconds === body.timeControlSeconds && clock.increment === increment)
                : increment !== 0 && variant === "chess")
        throw Error("Choose a supported time control.");
      if (body.lobby && (body.mode !== "standard" || variant === "bughouse" || body.friend || body.bot || body.teammates?.length))
        throw Error("Choose a two-player game for your open challenge.");
      if (body.lobby && variant === "chess" && !timed)
        throw Error("Choose a time control for your open challenge.");
      const initial=await fresh(variant,Math.max(1,Math.min(4,+body.dropCount||2)));
      if(timed)initial.clock={incrementMs:increment*1000,remaining:{w:body.timeControlSeconds*1000,b:body.timeControlSeconds*1000},startedAt:null};
      const teamBot = body.mode === "team" && body.bot === true && !body.friend;
      const botRating = teamBot ? { botRating: clampTeamComputerRating(body.botRating) } : {};
      if(variant==="bughouse" && (body.friend || body.teammates?.length)){
        const {data,error}=await db.rpc("create_bughouse_friend_game",{
          p_host:uid,p_opponent:body.friend || null,p_friends:body.teammates || [],
          p_name:String(body.name||"Bughouse").trim().slice(0,80)||"Bughouse",
          p_state:initial,p_settings:{bot:false},
        });
        if(error)throw error;
        return json(data);
      }
      if(body.mode==="team" && (body.friend || body.teammates?.length)){
        const {data,error}=await db.rpc("create_team_friend_game",{
          p_host:uid,p_opponent:body.friend || null,p_friends:body.teammates || [],
          p_variant:variant,p_name:String(body.name||"Team Chess").trim().slice(0,80)||"Team Chess",
          p_state:initial,p_settings:{bot:teamBot,...botRating,dropCount:Math.max(1,Math.min(4,+body.dropCount||2))},
        });
        if(error)throw error;
        return json(data);
      }
      if(body.friend){
        const {data,error}=await db.rpc("create_friend_game",{p_host:uid,p_friend:body.friend,p_mode:body.mode,p_variant:variant,p_name:String(body.name||"Friendly game").trim().slice(0,80)||"Friendly game",p_state:initial,p_settings:{bot:false,dropCount:Math.max(1,Math.min(4,+body.dropCount||2)),timeControlSeconds:timed?body.timeControlSeconds:0,incrementSeconds:timed?increment:0}});
        if(error)throw error;return json(data);
      }
      const { data, error } = await db
        .from("rooms")
        .insert({
          host: uid,
          name:
            String(body.name || "Chess room")
              .trim()
              .slice(0, 80) || "Chess room",
          mode: body.mode,
          variant,
          state: initial,
          members: [{ id: uid, team: "w", ...(variant === "bughouse" ? {board:0} : {}) }],
          settings: {
            bot: teamBot,
            ...(body.lobby === true ? {lobby:true} : {}),
            ...botRating,
            dropCount: Math.max(1, Math.min(4, +body.dropCount || 2)),
            timeControlSeconds:timed?body.timeControlSeconds:0,
            incrementSeconds:timed?increment:0,
          },
          status: teamBot ? "playing" : "waiting",
        })
        .select()
        .single();
      if (error) throw error;
      if (timed && data.settings.botAt && typeof EdgeRuntime !== "undefined") {
        // Preserve the player's authorization for the same host-only RPC used by Play.
        const player = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
          auth:{persistSession:false,autoRefreshToken:false},
          global:{headers:{Authorization:`Bearer ${token}`}},
        });
        EdgeRuntime.waitUntil(runQueueTimer(data.settings.botAt, async () => {
          const result = await player.rpc("claim_queue_bot",{p_room:data.id})
            .abortSignal(AbortSignal.timeout(3000));
          if (result.error || typeof result.data !== "number") throw Error("Claim unavailable");
          return result.data;
        }));
      }
      return json(data);
    }
    const readStart = performance.now();
    const {data:r,error}=await db.rpc("room_for_action",{p_room:body.room,p_actor:uid});
    const loaded = performance.now();
    if(error || !r)throw error || Error("Game not found.");
    let members = r.members as Member[],
      queue = r.queue as string[],
      state = r.state,
      status = r.status,
      deadline = r.deadline,
      marks = r.marks;
    const me = members.find((m) => m.id === uid),
      turn = (r.variant === "bughouse" && me?.board === 1 ? state.partner.fen : state.fen).split(" ")[1];
    async function commit() {
      const { data, error } = await db.rpc("commit_room", {
        p_id: r.id,
        p_revision: r.revision,
        p_state: state,
        p_members: members,
        p_queue: queue,
        p_status: status,
        p_deadline: deadline,
        p_marks: marks,
      });
      if (error) throw error;
      return data;
    }
    if (action === "cancel_friend_request") {
      if (r.host !== uid || !r.settings.invitedFriend)
        throw Error("Only the sender can cancel this game request.");
      if (status === "cancelled") return json(r);
      if (status !== "waiting" || members.some(member => member.id === r.settings.invitedFriend))
        throw Error("This game request is no longer pending.");
      status = "cancelled";
      return json(await commit());
    }
    if (action === "leave") {
      if (status === "cancelled" && me?.team) return json(r);
      if (r.mode !== "standard" || r.variant === "bughouse" || !me?.team ||
          !["waiting", "playing"].includes(status) || state.result !== "*")
        throw Error("This game cannot be left.");
      if (state.moves.length > (me.team === "b" ? 1 : 0))
        throw Error("You already moved. Resign to end the game.");
      status = "cancelled";
      if (state.clock) state = { ...state, clock: { ...state.clock, startedAt: null } };
      return json(await commit());
    }
    if (status === "cancelled") throw Error("This game request was canceled.");
    if (action === "join" && r.mode === "vote") {
      const {data,error}=await db.rpc("enter_vote_chess",{p_actor:uid,p_room:r.id,p_initial:null});
      if(error)throw error;
      return json(data);
    }
    if (action === "join" && r.variant === "bughouse") {
      const {data,error}=await db.rpc("join_bughouse_room",{p_room:r.id,p_actor:uid,p_invite:body.invite || null});
      if(error)throw error;
      return json(data);
    }
    if (action === "join" && r.mode === "team") {
      const {data,error}=await db.rpc("join_team_room",{p_room:r.id,p_actor:uid,p_team:body.team || null,p_invite:body.invite || null});
      if(error)throw error;
      return json(data);
    }
    if (action === "join") {
      if (body.lobby && (!r.settings.lobby || me)) throw Error("Challenge unavailable.");
      if (r.settings.lobby && !me) {
        if (status !== "waiting" || members.length !== 1 || Date.parse(r.updated_at) < Date.now()-45000)
          throw Error("This challenge is no longer open.");
        const block = await db.rpc("players_have_block",{p_first:uid,p_second:r.host});
        if (block.error || block.data !== false) throw Error("Challenge unavailable.");
      }
      if (r.mode === "standard" && !me && (r.settings.bot || (body.matchmaking && status !== "waiting"))) throw Error("The opponent seat is taken.");
      if(r.settings.invitedFriend && r.settings.invitedFriend!==uid && !me)throw Error("This game is reserved for an invited friend.");
      if (me && r.mode !== "throne") return json(r);
      if (
        me &&
        r.mode === "throne" &&
        !me.team &&
        !members.some((m) => m.team === "b")
      ) {
        me.team = "b";
        queue = queue.filter((id) => id !== uid);
      }
      if (!me) {
        let team: "w" | "b" | null = null;
        if (!members.some((m) => m.team === "w")) team = "w";
        else if (!members.some((m) => m.team === "b")) team = "b";
        members = [...members, { id: uid, team }];
      }
      if (
        r.mode === "throne" &&
        members.find((m) => m.id === uid)?.team === null &&
        !queue.includes(uid)
      )
        queue.push(uid);
      if (
        members.some((m) => m.team === "w") &&
        (r.settings.bot || members.some((m) => m.team === "b"))
      ) {
        status = state.result === "*" ? "playing" : "finished";
        if(state.clock && status === "playing" && r.status === "waiting")state={...state,clock:{...state.clock,startedAt:Date.now()}};
        if(state.speedrun && status === "playing" && r.status === "waiting")state={...state,speedrun:{...state.speedrun,startedAt:Date.now()}};
      }
      return json(await commit());
    }
    if (!me && finishing && r.mode === "throne") return json(r);
    if (!me) throw Error("Join the room first.");
    if (r.mode === "vote" && action !== "vote") throw Error("Submit a move ballot.");
    if (action === "marks") {
      if (r.mode !== "team" || !me.team)
        throw Error("Only team players can draw shared arrows.");
      if (!Array.isArray(body.marks) || body.marks.length > 64)
        throw Error("Too many marks.");
      marks = body.marks.filter(
        (m: any) =>
          /^[a-h][1-8]$/.test(m.from) &&
          /^[a-h][1-8]$/.test(m.to) &&
          /^#[0-9a-f]{6}$/i.test(m.color),
      );
      return json(await commit());
    }
    if (finishing) {
      if(r.mode!=="throne")throw Error("Finish is available in Throne.");
      if(me.team && status==="playing" && members.filter(m=>m.team).length===2){action="resign";}
      else {
        members=members.filter(m=>m.id!==uid);queue=queue.filter(id=>id!==uid);
        // A spectator leaving must not reset an ongoing game.
        if(me.team){
          const seated=members.filter(m=>m.team);if(seated[0])seated[0].team="w";
          while(seated.length<2 && queue.length){const next=members.find(m=>m.id===queue.shift());if(next){next.team=seated.length?"b":"w";seated.push(next);}}
          state={...await fresh(r.variant,r.settings.dropCount),lastGame:r.state.lastGame,lastWinner:r.state.lastWinner!==uid?r.state.lastWinner:undefined};
          status=seated.length===2?"playing":"waiting";marks=[];deadline=null;
        }
        return json(await commit());
      }
    }
    const clock=state.clock;
    const expired=!!clock && clock.startedAt!==null && clock.remaining[turn]-Math.max(0,receivedAt-clock.startedAt)<=0;
    if(action==="claim_timeout"){
      if(!me.team || status!=="playing" || state.result!=="*" || !expired)throw Error("The clock has not expired.");
    }
    if (!me.team || status !== "playing" || state.result !== "*")
      throw Error("This game is not active.");
    if (!["resign", "draw", "decline_draw", "claim_timeout"].includes(action) && me.team !== turn)
      throw Error(r.mode === "standard" ? "It is not your turn." : "It is not your team’s turn.");
    if (
      !finishing && ["move", "vote", "resign", "draw", "decline_draw"].includes(action) &&
      body.revision !== r.revision
    )
      throw Error("Position changed. Try again.");
    if(expired && clock){
      const c=new Chess(state.fen),winner=turn==="w"?"b":"w";
      const pieces=Object.values(c.board().flat().filter(Boolean)).filter((p:any)=>p.color===winner && p.type!=="k");
      state={...state,result:!pieces.length || c.isInsufficientMaterial()?"1/2-1/2":winner==="w"?"1-0":"0-1",clock:{...clock,remaining:{...clock.remaining,[turn]:0},startedAt:null}};
    }else if (action === "move" || action === "vote") {
      const next =
        r.variant === "chess"
          ? standardApply(state, String(body.move))
          : specialVariants.includes(r.variant) ? specialApply(
              state,
              body.specialAction || { type: "move", move: String(body.move) },
            ) : applyOnline(await onlineEngine(),r.variant,state,String(body.move),me.board||0);
      if (r.mode === "vote") {
        if (action !== "vote" || r.variant !== "chess")
          throw Error("Submit a move ballot.");
        const { error } = await db.rpc("cast_vote", {
          p_room: r.id,
          p_revision: state.moves.length,
          p_user: uid,
          p_move: String(body.move),
          p_state: next,
        });
        if (error) throw error;
        return json({ voted: true });
      }
      state = {...next,drawOffer:state.drawOffer === me.team ? state.drawOffer : undefined};
      if(clock)state={...state,clock:{incrementMs:clock.incrementMs||0,remaining:{...clock.remaining,[turn]:Math.max(0,clock.remaining[turn]-Math.max(0,receivedAt-clock.startedAt))+(clock.incrementMs||0)},startedAt:state.result==="*"?Date.now():null}};
      marks = [];
    } else if (action === "draw") {
      if (r.mode === "vote") throw Error("Draw offers are not available during a move ballot.");
      if (r.settings.bot || (state.drawOffer && state.drawOffer !== me.team)) {
        state = { ...state, drawOffer:undefined, result:"1/2-1/2" };
      } else {
        if (state.drawOffer === me.team) throw Error("Your draw offer is still pending.");
        state = { ...state, drawOffer:me.team };
      }
    } else if (action === "decline_draw") {
      if (!state.drawOffer || state.drawOffer === me.team) throw Error("There is no opponent draw offer to decline.");
      state = { ...state, drawOffer:undefined };
    } else if (action === "resign") {
      state = { ...state, result: (me.team === "w") !== (r.variant === "bughouse" && me.board === 1) ? "0-1" : "1-0" };
    } else throw Error("Unknown action.");
    if (
      r.settings.bot &&
      state.result === "*" &&
      state.fen.split(" ")[1] === "b"
    ) {
      const rating = clampTeamComputerRating(r.settings.botRating);
      const botClock = r.mode === "standard" ? state.clock : null;
      let delay = 1000;
      if (botClock) {
        const board = new Chess(state.fen);
        const options = board.moves({verbose:true});
        const lastTarget = state.moves.at(-1)?.slice(2,4);
        delay = queueBotThinkMs({
          legal:options.length, captures:options.filter(m => m.captured).length,
          check:board.inCheck(), recapture:options.some(m => m.captured && m.to === lastTarget),
          ply:state.moves.length, remaining:botClock.remaining.b,
          increment:botClock.incrementMs || 0, rating,
        });
      }
      const replyAt = performance.now() + delay;
      const move = await teamComputerMove(state.fen, state.moves, rating);
      if (move) {
        // Search time counts toward the pause. The board already previews the human move.
        const remaining = Math.ceil(replyAt - performance.now());
        if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
        const now = Date.now();
        const left = botClock && botClock.remaining.b - Math.max(0,now - botClock.startedAt);
        if (botClock && left <= 0) {
          const board = new Chess(state.fen);
          const material = board.board().flat().some(p => p?.color === "w" && p.type !== "k");
          state = {...state, result:material && !board.isInsufficientMaterial() ? "1-0" : "1/2-1/2",
            clock:{...botClock,remaining:{...botClock.remaining,b:0},startedAt:null}};
        } else {
          state = standardApply(state, move);
          if (botClock) state.clock = {...botClock, remaining:{...botClock.remaining,
            b:left+(botClock.incrementMs || 0)}, startedAt:now};
        }
      }
    }
    if(state.result!=="*" && state.clock)state={...state,clock:{...state.clock,startedAt:null}};
    const finishedState = state,
      finishedMembers = members.map((m) => ({ ...m }));
    if (state.result !== "*") status = "finished";
    if (state.result !== "*" && r.mode === "throne" && state.result === "1/2-1/2") {
      state = {...await fresh(r.variant,r.settings.dropCount),lastResult:finishedState.result,lastWinner:r.state.lastWinner,lastGame:{id:r.state.gameKey,position:{...finishedState,lastGame:undefined},result:finishedState.result,white:members.find(m=>m.team==="w")?.id,black:members.find(m=>m.team==="b")?.id,reason:"draw"}};
      status = members.filter(m=>m.team).length === 2 ? "playing" : "waiting";
      deadline=null; marks=[];
    }
    if (finishedState.result !== "*" && finishedState.result !== "1/2-1/2" && r.mode === "throne") {
      const winner = state.result === "1/2-1/2"
        ? members.find(m => m.id === r.state.lastWinner)
        : members.find((m) => m.team === (state.result === "0-1" ? "b" : "w"));
      queue=queue.filter(id=>!finishing || id!==uid);
      members = members.filter(m=>(!finishing || m.id!==uid) && (m.id===winner?.id || queue.includes(m.id))).map((m) => ({
        ...m,
        team: m.id === winner?.id ? "w" : null,
      }));
      const next = queue.shift();
      if (next) {
        const challenger = members.find((m) => m.id === next);
        if (challenger) challenger.team = "b";
      }
      state = {
        ...await fresh(r.variant, r.settings.dropCount),
        lastResult: finishedState.result,
        lastWinner: winner?.id,
        lastGame:{id:r.state.gameKey,position:{...finishedState,lastGame:undefined},result:finishedState.result,white:finishedMembers.find(m=>m.team==="w")?.id,black:finishedMembers.find(m=>m.team==="b")?.id,reason:finishing?"left":action==="resign"?"resignation":"checkmate",resignedBy:action==="resign"?uid:undefined},
      };
      status = next ? "playing" : "waiting";
      deadline = null;
      marks = [];
    }
    const commitStart = performance.now();
    const result = await commit();
    const committed = performance.now();
    if (
      finishedState.result !== "*" &&
      ["standard", "throne"].includes(r.mode) &&
      r.variant === "chess" &&
      !r.settings.bot
    ) {
      const w = finishedMembers.find((m) => m.team === "w"),
        b = finishedMembers.find((m) => m.team === "b");
      if (w && b) {
        const ratingTask = db.rpc("rate_game", {
          p_room: r.id,
          p_key: finishedState.gameKey,
          p_white: w.id,
          p_black: b.id,
          p_result: finishedState.result,
        }).then(({error})=>{if(error)console.error("Rating update failed",error.message);});
        if(typeof EdgeRuntime!=="undefined")EdgeRuntime.waitUntil(ratingTask);else await ratingTask;
      }
    }
    return json(result, 200, [
      `auth;dur=${(readStart - started).toFixed(1)}`,
      `room;dur=${(loaded - readStart).toFixed(1)}`,
      `rules;dur=${(commitStart - loaded).toFixed(1)}`,
      `commit;dur=${(committed - commitStart).toFixed(1)}`,
    ].join(", "));
  } catch (e) {
    return json(
      {
        error:
          e && typeof e === "object" && "message" in e
            ? String(e.message)
            : String(e),
      },
      400,
    );
  }
});
