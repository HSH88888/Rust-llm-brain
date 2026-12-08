#!/usr/bin/env bash
# 순수 러스트 뇌 → 안드로이드 arm64-v8a JNI .so
#   결과: android/app/src/main/jniLibs/arm64-v8a/librust_llm_brain.so
#   요구: rustup target add aarch64-linux-android, ANDROID_NDK_HOME(완전한 NDK)
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
OUT="$HERE/app/src/main/jniLibs/arm64-v8a/librust_llm_brain.so"
API="${ANDROID_API:-26}"
TARGET=aarch64-linux-android
[ -d "${ANDROID_NDK_HOME:-}" ] || { echo "ANDROID_NDK_HOME 를 지정하세요" >&2; exit 1; }
PRE="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt"
for h in linux-x86_64 darwin-x86_64 darwin-arm64; do
  [ -d "$PRE/$h" ] && HOSTDIR="$PRE/$h" && break
done
CLANG="$HOSTDIR/bin/aarch64-linux-android$API-clang"
[ -x "$CLANG" ] || { echo "NDK clang 을 찾지 못했습니다: $CLANG" >&2; exit 1; }
mkdir -p "$(dirname "$OUT")"
cd "$ROOT"
CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$CLANG" RUSTFLAGS="-C strip=symbols" \
  cargo build --release --lib --target "$TARGET"
cp "$ROOT/target/$TARGET/release/librust_llm_brain.so" "$OUT"
ls -l "$OUT"
