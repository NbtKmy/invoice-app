// localStorage は使えない場合がある (プライベートウィンドウ、サイトデータのブロック等)。
// 読み書きの例外は握りつぶし、記憶なしで動かす。
export function createStore(storage) {
  return {
    get(key) {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        storage?.setItem(key, value);
      } catch {
        // 記憶できないだけ。動作には影響しない。
      }
    },
    remove(key) {
      try {
        storage?.removeItem(key);
      } catch {
        // 消せなくても動作には影響しない。
      }
    },
  };
}
