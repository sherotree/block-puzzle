import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toCallToolResult } from "./result.ts";
import {
  binLevelCodec,
  cutPiece,
  generateLevel,
  getHint,
  inspectLevel,
  solvePuzzle,
} from "./tools.ts";

export const SERVER_NAME = "io.github.sherotree/block-puzzle-torture";
export const SERVER_VERSION = "0.1.0";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const cellSchema = z.tuple([z.number(), z.number()]);
const cellsSchema = z.array(cellSchema).max(64);
const seamSchema = z.object({
  axis: z.enum(["v", "h"]),
  k: z.number().int(),
});
const posSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
});

const bodyPlanSchema = z.union([
  z.object({ type: z.literal("decoy") }),
  z.object({ type: z.literal("whole"), pos: posSchema }),
  z.object({
    type: z.literal("parts"),
    keep: z.record(z.string(), posSchema),
  }),
  z.object({
    type: z.literal("cut"),
    seam: seamSchema,
    keep: z.record(z.string(), posSchema),
  }),
]);

const puzzleBodySchema = z.object({
  cells: cellsSchema,
  w: z.number().int(),
  h: z.number().int(),
  isPart: z.boolean(),
  hasFace: z.boolean(),
  canCut: z.boolean(),
  color: z.number().int(),
  plan: bodyPlanSchema,
  src: z.object({
    cells: cellsSchema,
    w: z.number().int(),
    h: z.number().int(),
    axis: z.enum(["v", "h"]),
    k: z.number().int(),
    idx: z.number().int(),
  }).optional(),
});

const coverPuzzleSchema = z.object({
  n: z.number().int(),
  outside: z.array(z.number().int()).max(256),
  defects: z.array(z.number().int()).max(256),
  kinds: z.array(z.string()).max(64),
  cuts: z.number().int(),
  K: z.number().int(),
  bodies: z.array(puzzleBodySchema).max(64),
});

/**
 * Build the stdio MCP server. Tools are read-only wrappers of
 * `block-puzzle-torture@0.1.0`. Never write to stdout from callers;
 * the transport owns JSON-RPC on stdout.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  server.registerTool(
    "generate_level",
    {
      title: "Generate Level",
      description:
        "Generate a deterministic solvable Block Puzzle Torture level. " +
        "Pass `level` (1-based) to wrap puzzleForLevel/levelSpec (the real game recipe). " +
        "Or pass `tier` (0-5) and `seed` to wrap generatePuzzle; optional `cuts` then applies withCuts " +
        "with the same seed mix as buildPuzzle. Set ascii=true for a board preview of intended placements. " +
        "Pieces never rotate. Decoys have sol=null and no cut mod.",
      inputSchema: {
        level: z.number().int().min(1).max(10_000).describe("1-based game level (uses puzzleForLevel)").optional(),
        tier: z.number().int().min(0).max(5).describe("Difficulty band 0-5 for generatePuzzle").optional(),
        seed: z.number().int().describe("Seed for generatePuzzle / withCuts").optional(),
        cuts: z.number().int().min(0).describe("Cut budget when using tier+seed (withCuts)").optional(),
        ascii: z.boolean().describe("Include an ASCII board of intended placements").optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(generateLevel(args)),
  );

  server.registerTool(
    "solve_puzzle",
    {
      title: "Solve Puzzle",
      description:
        "Exact-cover solve. Provide `level` to solve puzzleForLevel via solverUnit+solveTiling " +
        "(one concrete solution; pieces that are decoys are omitted, cut-mods are cuttable). " +
        "Provide `binLine` to decode a compact rescue round, run verifyPlan, and countSolutions (bounded). " +
        "Or pass `n` + `pieces` (cells, optional w/h, cuttable boolean|'part') and optional blockedCells. " +
        "cutsLeft and nodeLimit match solveTiling (default limit 300000). ascii previews the found placement.",
      inputSchema: {
        level: z.number().int().min(1).max(10_000).optional(),
        binLine: z.string().max(20_000).describe("Compact BIN_ROUNDS_RAW line").optional(),
        n: z.number().int().min(1).max(16).describe("Board size for a raw piece list").optional(),
        pieces: z.array(z.object({
          cells: cellsSchema,
          w: z.number().int().optional(),
          h: z.number().int().optional(),
          cuttable: z.union([z.boolean(), z.literal("part")]).optional(),
        })).max(32).optional(),
        blockedCells: z.array(cellSchema).max(256).describe("Defective/occupied cells [x,y]").optional(),
        cutsLeft: z.number().int().min(0).optional(),
        nodeLimit: z.number().int().min(1).optional(),
        countLimit: z.number().int().min(1).describe("countSolutions cap for binLine (default 2)").optional(),
        ascii: z.boolean().optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(solvePuzzle(args)),
  );

  server.registerTool(
    "get_hint",
    {
      title: "Get Hint",
      description:
        "Next-step hint: {kind:'place', pieceId, pos}, {kind:'cut', pieceId, seam}, " +
        "{kind:'remove', pieceId}, {kind:'stuck'}, or {kind:'unknown'}. " +
        "`level` uses gameFromPuzzle(puzzleForLevel(L)).hint(); `binLine` uses gameFromRound. " +
        "Or pass n + pieces (HintPiece: id, cells, pos, canCut, isPart, optional plan/cut) and cutsLeft " +
        "to wrap nextHint. preferredId biases the search. Pieces never rotate.",
      inputSchema: {
        level: z.number().int().min(1).max(10_000).optional(),
        binLine: z.string().max(20_000).optional(),
        n: z.number().int().min(1).max(16).optional(),
        pieces: z.array(z.object({
          id: z.number().int(),
          block: z.number().int().optional(),
          cells: cellsSchema,
          w: z.number().int().optional(),
          h: z.number().int().optional(),
          pos: posSchema.nullable().optional(),
          canCut: z.boolean().optional(),
          isPart: z.boolean().optional(),
          discarded: z.boolean().optional(),
          cut: z.object({
            axis: z.enum(["v", "h"]),
            k: z.number().int(),
            idx: z.number().int().optional(),
          }).optional(),
          plan: bodyPlanSchema.optional(),
        })).max(32).optional(),
        cutsLeft: z.number().int().min(0).optional(),
        preferredId: z.number().int().optional(),
        nodeLimit: z.number().int().min(1).optional(),
        cutsTotal: z.number().int().min(0).optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(getHint(args)),
  );

  server.registerTool(
    "cut_piece",
    {
      title: "Cut Piece",
      description:
        "Simulate a one-seam guillotine cut. Wraps cutOptions, partsFor, and splitBySeam. " +
        "axis 'v' cuts between columns k-1 and k; 'h' between rows. " +
        "Omit seam to list every option. With seam, returns fragments and valid=true when there are " +
        "at least two 4-connected parts (the same rule as Game.cut). Shape.offs is omitted; cells are [x,y].",
      inputSchema: {
        cells: cellsSchema.describe("Polyomino cells"),
        w: z.number().int().optional(),
        h: z.number().int().optional(),
        seam: seamSchema.optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(cutPiece(args)),
  );

  server.registerTool(
    "bin_level_codec",
    {
      title: "Bin Level Codec",
      description:
        "Encode or decode compact bin-rescue level strings (the BIN_ROUNDS_RAW format in bin.js). " +
        "action=decode requires `line` (decodeRound); optional verify (default true) runs verifyPlan and countSolutions. " +
        "action=encode requires `puzzle` (CoverPuzzle JSON) and returns encodeRound. " +
        "action=encode_shape / decode_shape wrap encodeShape / shapeFrom (`wh` + base-36 bitmask).",
      inputSchema: {
        action: z.enum(["encode", "decode", "encode_shape", "decode_shape"]),
        line: z.string().max(20_000).optional(),
        puzzle: coverPuzzleSchema.optional(),
        cells: cellsSchema.optional(),
        w: z.number().int().optional(),
        h: z.number().int().optional(),
        code: z.string().max(64).optional(),
        verify: z.boolean().optional(),
        countLimit: z.number().int().min(1).optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(binLevelCodec(args as Parameters<typeof binLevelCodec>[0])),
  );

  server.registerTool(
    "inspect_level",
    {
      title: "Inspect Level",
      description:
        "Inspect a classic 1-based level or a compact bin-rescue line. " +
        "Returns levelSpec/TIERS, piece stats, a headless Game snapshot (ids match get_hint), " +
        "and the current hint. ascii=true adds a board preview of the intended/plan placement.",
      inputSchema: {
        level: z.number().int().min(1).max(10_000).optional(),
        binLine: z.string().max(20_000).optional(),
        ascii: z.boolean().optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => toCallToolResult(inspectLevel(args)),
  );

  return server;
}
