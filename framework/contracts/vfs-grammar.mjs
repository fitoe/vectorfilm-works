/**
 * VF-Framework v8 — Formal Peggy PEG Grammar for `.vfs` Screenplay DSL Tokens
 * (`framework/contracts/vfs-grammar.mjs`)
 *
 * Replaces ad-hoc regex splitting for actor placement tokens (`id@from->to(mods)`),
 * scene headers (`# sc1 [loc@variant] (mods)`), and bracket directives (`[insert: ...]`)
 * with a compiled Peggy PEG parser providing exact syntax validation & structured AST nodes.
 */
import peggy from "peggy";

const VFS_PEG_SOURCE = `
Start
  = SceneHeader
  / ActorPlacement

SceneHeader
  = "#" _ id:Ident _ "[" _ loc:LocRef _ "]" mods:(_ "(" _ m:ParenBody _ ")" { return m; })? _ {
      return { kind: "scene_header", id, location: loc.location, variant: loc.variant, mods: mods || "" };
    }

LocRef
  = loc:[^@\\] \\t\\r\\n]+ variant:("@" v:[^\\] \\t\\r\\n]+ { return v.join(""); })? {
      return { location: loc.join("").trim(), variant: variant ? variant.trim() : null };
    }

ActorPlacement
  = _ id:ActorId loc:LocClause? _ paren:("(" _ m:ParenBody _ ")" { return m; })? _ {
      return {
        kind: "actor_placement",
        id: id.trim(),
        anchor: loc ? loc.anchor : null,
        from: loc ? loc.from : null,
        move_to: loc ? loc.move_to : null,
        parenStr: paren ? paren.trim() : "",
      };
    }

LocClause
  = "@" _ f:SlotId _ "->" _ t:SlotId { return { anchor: null, from: f, move_to: t }; }
  / "@" _ a:SlotId { return { anchor: a, from: null, move_to: null }; }
  / _ "->" _ t:SlotId { return { anchor: null, from: null, move_to: t }; }

ActorId
  = chars:(!("->") ch:[^@( \\t\\r\\n] { return ch; })+ { return chars.join(""); }

SlotId
  = chars:(!("->") ch:[^( \\t\\r\\n] { return ch; })+ { return chars.join(""); }

Ident
  = chars:[^\\[\\] \\t\\r\\n]+ { return chars.join(""); }

ParenBody
  = chars:[^)]* { return chars.join(""); }

_ "whitespace"
  = [ \\t]*
`;

export const vfsPegParser = peggy.generate(VFS_PEG_SOURCE, {
  allowedStartRules: ["Start", "SceneHeader", "ActorPlacement"],
});

export function parseActorPlacementPeg(token) {
  return vfsPegParser.parse(String(token || "").trim(), { startRule: "ActorPlacement" });
}

export function parseSceneHeaderPeg(line) {
  return vfsPegParser.parse(String(line || "").trim(), { startRule: "SceneHeader" });
}
