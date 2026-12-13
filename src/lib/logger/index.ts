import { type ConsolaInstance, createConsola } from "consola";

const isClientProduction =
  typeof window !== "undefined" && process.env.NODE_ENV === "production";

/**
 * 共通ロガーインスタンス
 * クライアント側の production ビルド時はログ出力を完全に抑止する。
 */
export const logger: ConsolaInstance = createConsola({
  level: isClientProduction
    ? -999
    : process.env.NODE_ENV === "production"
      ? 3
      : 4,
});

/**
 * タグ付きロガーを生成する
 */
export const createLogger = (tag: string): ConsolaInstance =>
  logger.withTag(tag);
