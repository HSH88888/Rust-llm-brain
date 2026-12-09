//! 🧠 rust-llm-brain — 순수 러스트 초경량 판단 뇌.
//!
//! 말을 듣고 30감정 × 4강도 = 120개 표정 중 하나로 답한다. 문장을 지어내지는 않는다.
//!
//! * [`encoder`] — 한국어 글자/자모 n-gram + 감정 단서 656차원 귀(옛 뇌와 같다)
//! * [`tokens`] — 어절과 n-gram 열쇠
//! * [`engram`] — n-gram 표: 계산 없이 찾기만 하는 기억(16,384줄)
//! * [`model`] — 옛 신경망 + n-gram 표 + Sparse Attention(Indexer) + 로봇별 MoE
//! * [`persona`] — 전문가 6명과 학생 로봇 15명의 성격
//! * [`brain`] — 로봇별 기분·가르치기·교감·저장
//! * [`behavior`] — 몸으로 하는 행동(혼자·함께·자유 시간)을 러스트가 정한다
//! * [`classroom`] — 대통령 로봇과 학생 15명의 교실 시뮬레이션
//!
//! 외부 크레이트는 0개다.

pub mod behavior;
pub mod brain;
pub mod classroom;
pub mod corpus;
pub mod corpus_extra;
pub mod corpus_twist;
pub mod corpus_wide;
pub mod encoder;
pub mod engram;
pub mod eval;
pub mod lexicon;
pub mod model;
pub mod persona;
pub mod rng;
pub mod states;
pub mod store;
pub mod teacher;
pub mod tokens;

#[cfg(any(target_os = "android", feature = "jni-host"))]
pub mod jni;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
