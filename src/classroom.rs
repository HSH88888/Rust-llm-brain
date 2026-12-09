//! 교실 — 대통령 로봇 한 명과 학생 로봇 15명.
//!
//! 한 걸음(`step`)마다:
//! 1. 대통령이 반 분위기를 읽고 다음에 할 말(칭찬·좋은 소식·위로·주의·질문·휴식…)을 고른다.
//! 2. 학생 15명이 **각자 자기 성격 전문가**로 새 뇌를 거쳐 표정으로 반응한다.
//!    같은 말을 옛 뇌(성격 없음)가 들었으면 어땠을지도 함께 남긴다.
//! 3. 성격에 비춰 봐도 엉뚱하게 반응한 학생이 있으면 대통령이 가르친다(그 학생의 뇌가 실제로 배운다).
//! 4. 같은 감정을 느낀 학생 둘이 서로 조금 닮아 간다(교감).
//!
//! 사용자는 옆에서 지켜보거나(`step`), 대통령 대신 직접 말할 수 있다(`say`).

use std::path::Path;

use crate::behavior::{plan_free, plan_reactions, Act, Free, Together};
use crate::brain::{Brain, Focus, Reaction};
use crate::model::decode;
use crate::persona::{style_target, STYLE_NAMES};
use crate::rng::Rng;
use crate::states::{state, VARIANT_COUNT};

/// 대통령이 하는 말의 종류
pub const INTENTS: [&str; 9] = ["좋은 소식", "칭찬", "질문", "안 좋은 소식", "주의", "격려", "휴식", "깜짝 발표", "놀이"];

/// (말의 종류, 말, 학생들이 보일 법한 감정)
pub const LINES: &[(usize, &str, usize)] = &[
    (0, "내일은 다 같이 소풍 갑니다!", 7),
    (0, "이번 주 금요일은 수업 없이 운동회예요", 7),
    (0, "우리 반이 청소 대회에서 일등 했어요", 4),
    (0, "오늘 급식에 치킨이 나온대요", 0),
    (0, "방학이 일주일 앞으로 다가왔어요", 1),
    (0, "오늘 일정은 아침 조회 끝나고 국어랑 수학 수업을 하고 점심 먹은 다음에 과학실로 이동해서 실험을 하는데 그 실험이 정말 기대돼요", 1),
    (1, "모두 오늘 정말 잘했어요, 자랑스러워요", 4),
    (1, "어제 숙제 다 해 온 사람 손! 다들 훌륭해요", 4),
    (1, "여러분 덕분에 학교가 깨끗해졌어요, 고마워요", 5),
    (1, "지난주에 다들 열심히 준비해서 발표회도 하고 청소도 하고 체육대회 연습도 했는데 그 모든 걸 보고 다들 우리 반이 최고라고 칭찬했어요", 4),
    (2, "여러분, 하늘은 왜 파랄까요?", 9),
    (2, "로봇에게도 마음이 있을까요?", 9),
    (2, "이 상자 안에 뭐가 들었는지 맞혀 볼 사람?", 9),
    (2, "오늘 배울 건 아주 신기한 실험이에요, 어떻게 될지 궁금하죠?", 9),
    (3, "비가 와서 오늘 소풍은 취소됐어요", 23),
    (3, "운동장 공사 때문에 한 달 동안 체육이 없어요", 23),
    (3, "우리 반 친구 한 명이 전학을 가게 됐어요", 23),
    (3, "아침부터 계속 비가 오고 버스도 늦고 급식실 공사도 하고 있어서 오늘 점심은 교실에서 빵으로 먹어야 해요", 23),
    (4, "복도에서 뛰면 안 된다고 몇 번 말했어요", 22),
    (4, "숙제 안 해 온 사람이 너무 많아요", 22),
    (4, "조용히! 지금부터 집중하세요", 10),
    (4, "다음 주 월요일에 시험이 있으니 지금부터 준비하세요", 10),
    (5, "끝까지 해 보자, 여러분은 할 수 있어요", 6),
    (5, "내일 발표하는 친구들 모두 힘내세요", 6),
    (5, "틀려도 괜찮아요, 다시 해 보면 돼요", 20),
    (5, "시험 못 봤다고 너무 속상해하지 마세요, 다음에 잘하면 돼요", 20),
    (6, "점심 먹고 나니 다들 졸리죠?", 13),
    (6, "오늘 운동장 열 바퀴 뛰느라 다들 지쳤죠", 29),
    (6, "잠깐 쉬는 시간이에요, 편하게 있어요", 11),
    (6, "힘들었죠? 오늘은 일찍 끝내고 쉬어요", 20),
    (7, "깜짝 발표! 오늘 새 친구가 왔어요!", 17),
    (7, "교실에 다람쥐가 들어왔어요!", 17),
    (7, "대통령 생일이라고 여러분이 몰래 준비한 거 다 봤어요, 고마워요", 3),
    (8, "퀴즈 내 볼게요, 틀리면 간지럼 벌칙!", 8),
    (8, "오늘은 거꾸로 말하기 놀이를 해 볼까요", 8),
    (8, "가위바위보 해서 이긴 사람이 먼저 간식 먹기!", 8),
];

#[derive(Clone)]
pub struct Seat {
    pub id: usize,
    pub reaction: Reaction,
    /// 몸으로 하는 행동(러스트가 정함)
    pub act: Act,
}

#[derive(Clone)]
pub struct Teaching {
    pub student: usize,
    pub before: usize,
    pub after: usize,
    pub target: usize,
}

#[derive(Clone)]
pub struct Event {
    pub tick: u64,
    pub by_user: bool,
    pub intent: Option<usize>,
    pub reason: String,
    pub text: String,
    pub focus: Vec<Focus>,
    pub old_state: usize,
    pub seats: Vec<Seat>,
    pub teaching: Option<Teaching>,
    pub bond: Option<(usize, usize, usize)>,
    pub mood: String,
    pub infer_us: f32,
    /// 이번 말이 끝난 뒤 학생마다의 성격 기울기(가르침·교감이 반영된 값)
    pub biases: Vec<[f32; crate::model::EXPERTS]>,
    /// 함께 하는 행동(하이파이브·토닥이기·춤)
    pub together: Vec<Together>,
}

pub struct Classroom {
    pub brain: Brain,
    old: Brain,
    rng: Rng,
    tick: u64,
    last_line: usize,
    last_mood: [usize; 5],
}

/// 몇 걸음마다 바뀐 것을 저장할까(앱이 갑자기 꺼져도 교감·친밀도가 남게).
const SAVE_EVERY: u64 = 8;

/// 반 분위기 묶음: 0 밝음 · 1 가라앉음 · 2 들뜸 · 3 지침 · 4 어리둥절
fn group_of(emotion: usize) -> usize {
    match emotion {
        21..=26 | 28 => 1,
        7 | 8 | 1 | 17 => 2,
        12 | 13 | 29 => 3,
        9 | 14 | 18 | 19 => 4,
        _ => 0,
    }
}

const GROUP_NAMES: [&str; 5] = ["밝음", "가라앉음", "들뜸", "지침", "어리둥절"];

fn polarity(emotion: usize) -> i32 {
    match emotion {
        0..=8 | 20 => 1,
        21..=29 => -1,
        _ => 0,
    }
}

impl Classroom {
    pub fn new() -> Self {
        Self::with_brain(Brain::new_brain(), 2026)
    }

    pub fn open(dir: &Path) -> Self {
        Self::with_brain(Brain::open(dir), dir.as_os_str().len() as u64 + 2026)
    }

    fn with_brain(brain: Brain, seed: u64) -> Self {
        Classroom {
            brain,
            old: Brain::old_brain(),
            rng: Rng::new(seed),
            tick: 0,
            last_line: usize::MAX,
            last_mood: [15, 0, 0, 0, 0],
        }
    }

    /// 친한 정도[i][j] — 교감·위로를 함께 할수록 쌓인다(뇌가 들고, 저장 파일에 함께 담긴다).
    pub fn affinity(&self) -> &[Vec<f32>] {
        &self.brain.affinity
    }

    /// 바뀐 것(교감·친밀도·가르침)을 지금 저장한다. 앱을 닫을 때 부른다.
    pub fn save(&mut self) -> std::io::Result<bool> {
        self.brain.save_if_dirty()
    }

    pub fn student_count(&self) -> usize {
        self.brain.personas.len()
    }

    /// 대통령이 반 분위기를 읽고 다음 말의 종류를 고른다.
    fn choose_intent(&mut self) -> (usize, String) {
        let n = self.student_count().max(1) as f32;
        let share = |g: usize| self.last_mood[g] as f32 / n;
        if self.tick == 0 {
            return (0, "첫 인사로 좋은 소식부터 전하기로 했어요".into());
        }
        if share(1) >= 0.45 {
            let i = if self.rng.f32() < 0.5 { 5 } else { 0 };
            return (i, format!("반 분위기가 가라앉아서({}명) {}을(를) 하기로 했어요", self.last_mood[1], INTENTS[i]));
        }
        if share(3) >= 0.35 {
            return (6, format!("지친 학생이 많아서({}명) 쉬게 해 주기로 했어요", self.last_mood[3]));
        }
        if share(2) >= 0.5 {
            return (4, format!("너무 들떠 있어서({}명) 집중시키기로 했어요", self.last_mood[2]));
        }
        if share(4) >= 0.4 {
            return (2, format!("어리둥절한 학생이 많아서({}명) 질문으로 생각을 열어 보기로 했어요", self.last_mood[4]));
        }
        let i = self.rng.below(INTENTS.len());
        (i, format!("분위기가 무난해서 {}을(를) 골랐어요", INTENTS[i]))
    }

    fn pick_line(&mut self, intent: usize) -> usize {
        let options: Vec<usize> = (0..LINES.len()).filter(|i| LINES[*i].0 == intent && *i != self.last_line).collect();
        let i = if options.is_empty() { self.rng.below(LINES.len()) } else { options[self.rng.below(options.len())] };
        self.last_line = i;
        i
    }

    /// 자유 시간 계획(학생마다 무엇을 할지). 지금 기분과 친한 정도를 본다.
    pub fn free_time(&mut self) -> Vec<Free> {
        let mood: Vec<usize> = (0..self.student_count()).map(|i| self.brain.mood_state(Some(i)) / VARIANT_COUNT).collect();
        plan_free(&self.brain.personas, &mood, &self.brain.affinity, &mut self.rng)
    }

    /// 지켜보기: 대통령이 스스로 한마디 한다.
    pub fn step(&mut self) -> Event {
        let (intent, reason) = self.choose_intent();
        let line = self.pick_line(intent);
        let (_, text, emotion) = LINES[line];
        self.run(text, Some(intent), Some(emotion), reason, false)
    }

    /// 사용자가 대통령 대신 말한다. (가르침은 하지 않는다 — 정답을 모르니까)
    pub fn say(&mut self, text: &str) -> Event {
        let text = text.trim();
        let text = if text.is_empty() { "안녕하세요 여러분" } else { text };
        self.run(text, None, None, "내가 대통령 대신 말했어요".into(), true)
    }

    fn run(&mut self, text: &str, intent: Option<usize>, expected: Option<usize>, reason: String, by_user: bool) -> Event {
        self.tick += 1;
        let n = self.student_count();
        let mut seats = Vec::with_capacity(n);
        let mut total_ns = 0u64;
        for i in 0..n {
            let r = self.brain.hear(Some(i), text);
            total_ns += r.infer_ns;
            seats.push(Seat { id: i, reaction: r, act: Act::Idle });
        }
        let focus = self.brain.hear(None, text).focus;
        let old_state = self.old.hear(None, text).state;

        // ---- 가르치기: 성격에 비춰 봐도 감정의 방향이 반대인 학생 ----
        let mut teaching = None;
        if let Some(e) = expected {
            let mut wrong = Vec::new();
            for s in &seats {
                let mix = self.brain.personas[s.id].mix;
                let want = decode(&style_target(&mix, e, 1)).0;
                let got = s.reaction.state / VARIANT_COUNT;
                let w = want / VARIANT_COUNT;
                if got != w && (polarity(got) * polarity(w) < 0 || (polarity(w) != 0 && polarity(got) == 0 && self.rng.f32() < 0.3)) {
                    wrong.push((s.id, want));
                }
            }
            if !wrong.is_empty() && self.rng.f32() < 0.8 {
                let (sid, want) = wrong[self.rng.below(wrong.len())];
                let before = seats[sid].reaction.state;
                let r = self.brain.teach(Some(sid), text, want);
                teaching = Some(Teaching { student: sid, before, after: r.state, target: want });
                seats[sid].reaction = r;
            }
        }

        // ---- 교감: 같은 감정을 느낀 둘이 서로 조금 닮아 간다 ----
        let mut bond = None;
        let mut pairs = Vec::new();
        for a in 0..n {
            for b in a + 1..n {
                if seats[a].reaction.state / VARIANT_COUNT == seats[b].reaction.state / VARIANT_COUNT {
                    pairs.push((a, b));
                }
            }
        }
        if !pairs.is_empty() && self.rng.f32() < 0.5 {
            let (a, b) = pairs[self.rng.below(pairs.len())];
            self.brain.absorb(a, b, 0.15);
            self.brain.absorb(b, a, 0.15);
            bond = Some((a, b, seats[a].reaction.state / VARIANT_COUNT));
        }

        // ---- 몸으로 하는 행동(혼자 + 함께) ----
        let emotions: Vec<(usize, usize)> = seats.iter().map(|s| (s.reaction.state / VARIANT_COUNT, s.reaction.state % VARIANT_COUNT)).collect();
        let (acts, together) = plan_reactions(
            &emotions,
            &self.brain.personas,
            bond.map(|(a, b, _)| (a, b)),
            teaching.as_ref().map(|t| t.student),
            &mut self.rng,
        );
        for (s, a) in seats.iter_mut().zip(acts) {
            s.act = a;
        }
        for t in &together {
            let m = t.members();
            let w = if matches!(t, Together::Pat { .. }) { 0.6 } else { 0.4 };
            for &a in &m {
                for &b in &m {
                    if a != b {
                        let cell = &mut self.brain.affinity[a][b];
                        *cell = (*cell + w).min(10.0);
                        self.brain.mark_dirty();
                    }
                }
            }
        }

        // 몇 걸음마다 한 번씩만 디스크에 쓴다(가르침은 그 자리에서 저장되고, 교감·친밀도는 여기서).
        if self.tick % SAVE_EVERY == 0 {
            let _ = self.brain.save_if_dirty();
        }

        let mut groups = [0usize; 5];
        for s in &seats {
            groups[group_of(s.reaction.state / VARIANT_COUNT)] += 1;
        }
        self.last_mood = groups;
        let top = (0..5).max_by_key(|g| groups[*g]).unwrap_or(0);
        let mood = format!("{} {}명", GROUP_NAMES[top], groups[top]);
        Event {
            tick: self.tick,
            by_user,
            intent,
            reason,
            text: text.to_string(),
            focus,
            old_state,
            seats,
            teaching,
            bond,
            mood,
            infer_us: total_ns as f32 / 1000.0 / n.max(1) as f32,
            biases: self.brain.personas.iter().map(|p| p.bias()).collect(),
            together,
        }
    }
}

impl Default for Classroom {
    fn default() -> Self {
        Self::new()
    }
}

// ---------------------------------------------------------------- JSON

pub fn esc(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\n' => o.push_str("\\n"),
            '\r' => o.push_str("\\r"),
            '\t' => o.push_str("\\t"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

fn rgb(c: [u8; 3]) -> String {
    format!("\"#{:02x}{:02x}{:02x}\"", c[0], c[1], c[2])
}

fn state_json(id: usize) -> String {
    let s = state(id);
    format!(
        "{{\"id\":{},\"name\":{},\"emotion\":{},\"e\":{},\"v\":{},\"color\":{},\"accent\":{}}}",
        id,
        esc(&s.name),
        esc(s.emotion_name),
        s.emotion,
        s.variant,
        rgb(s.color),
        rgb(s.accent)
    )
}

/// 학생 명단(처음 한 번)
pub fn roster_json(c: &Classroom) -> String {
    let mut o = String::from("{\"styles\":[");
    for (i, n) in STYLE_NAMES.iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        o.push_str(&esc(n));
    }
    o.push_str("],\"students\":[");
    for (i, p) in c.brain.personas.iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        let bias = p.bias();
        let mix: Vec<String> = p.mix.iter().map(|m| format!("{:.2}", m)).collect();
        let b: Vec<String> = bias.iter().map(|m| format!("{:.2}", m)).collect();
        // 바퀴 속도: 활발할수록 빠르고 느긋할수록 느리다
        let speed = 1.0 + 0.7 * p.mix[1] + 0.2 * p.mix[2] - 0.35 * p.mix[4] - 0.1 * p.mix[3];
        o.push_str(&format!(
            "{{\"id\":{},\"name\":{},\"trait\":{},\"mix\":[{}],\"bias\":[{}],\"main\":{},\"speed\":{:.2}}}",
            i,
            esc(p.name),
            esc(p.trait_name),
            mix.join(","),
            b.join(","),
            p.main_style(),
            speed
        ));
    }
    o.push_str(&format!(
        "],\"params\":{},\"taught\":{},\"version\":{}}}",
        c.brain.model.param_count(),
        c.brain.taught().len(),
        esc(crate::VERSION)
    ));
    o
}

pub fn event_json(e: &Event) -> String {
    let mut o = String::with_capacity(4096);
    o.push_str(&format!(
        "{{\"tick\":{},\"byUser\":{},\"intent\":{},\"reason\":{},\"text\":{},\"mood\":{},\"inferUs\":{:.1},\"old\":{},",
        e.tick,
        e.by_user,
        e.intent.map(|i| esc(INTENTS[i])).unwrap_or_else(|| "null".into()),
        esc(&e.reason),
        esc(&e.text),
        esc(&e.mood),
        e.infer_us,
        state_json(e.old_state)
    ));
    o.push_str("\"focus\":[");
    for (i, f) in e.focus.iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        o.push_str(&format!("{{\"w\":{},\"read\":{},\"a\":{:.3}}}", esc(&f.word), f.read, f.weight));
    }
    o.push_str("],\"seats\":[");
    for (i, s) in e.seats.iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        let r = &s.reaction;
        let ex: Vec<String> = r.experts.iter().map(|(x, g)| format!("{{\"s\":{},\"g\":{:.2}}}", x, g)).collect();
        let bias: Vec<String> = e.biases.get(i).map(|b| b.iter().map(|v| format!("{:.2}", v)).collect()).unwrap_or_default();
        o.push_str(&format!(
            "{{\"id\":{},\"state\":{},\"conf\":{:.2},\"experts\":[{}],\"remembered\":{},\"bias\":[{}],\"act\":{},\"actName\":{}}}",
            s.id,
            state_json(r.state),
            r.emotion_confidence,
            ex.join(","),
            r.remembered,
            bias.join(","),
            esc(s.act.key()),
            esc(s.act.korean())
        ));
    }
    o.push_str("],\"together\":[");
    for (i, t) in e.together.iter().enumerate() {
        if i > 0 {
            o.push(',');
        }
        match t {
            Together::HighFive { a, b } => o.push_str(&format!("{{\"kind\":\"highfive\",\"a\":{a},\"b\":{b}}}")),
            Together::Pat { a, b } => o.push_str(&format!("{{\"kind\":\"pat\",\"a\":{a},\"b\":{b}}}")),
            Together::Dance { members } => {
                let m: Vec<String> = members.iter().map(|x| x.to_string()).collect();
                o.push_str(&format!("{{\"kind\":\"dance\",\"members\":[{}]}}", m.join(",")));
            }
        }
    }
    o.push_str("],\"teach\":");
    match &e.teaching {
        Some(t) => o.push_str(&format!(
            "{{\"student\":{},\"before\":{},\"after\":{},\"target\":{}}}",
            t.student,
            state_json(t.before),
            state_json(t.after),
            state_json(t.target)
        )),
        None => o.push_str("null"),
    }
    o.push_str(",\"bond\":");
    match e.bond {
        Some((a, b, em)) => o.push_str(&format!("{{\"a\":{},\"b\":{},\"emotion\":{}}}", a, b, esc(state(em * VARIANT_COUNT).emotion_name))),
        None => o.push_str("null"),
    }
    o.push('}');
    o
}

/// 자유 시간 계획 JSON
pub fn free_json(plan: &[Free]) -> String {
    let items: Vec<String> = plan
        .iter()
        .enumerate()
        .map(|(i, f)| match f.with() {
            Some(j) => format!("{{\"id\":{i},\"do\":{},\"with\":{j}}}", esc(f.key())),
            None => format!("{{\"id\":{i},\"do\":{}}}", esc(f.key())),
        })
        .collect();
    format!("{{\"plans\":[{}]}}", items.join(","))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_student_gets_an_action_and_friendships_grow() {
        let mut c = Classroom::new();
        let mut any_together = 0;
        for _ in 0..25 {
            let e = c.step();
            assert!(e.seats.iter().all(|s| !s.act.key().is_empty()));
            any_together += e.together.len();
            let j = event_json(&e);
            assert!(j.contains("\"act\":") && j.contains("\"together\":["));
        }
        assert!(any_together > 0, "25번 중 한 번은 함께 하는 행동이 있어야 한다");
        let total: f32 = c.affinity().iter().flatten().sum();
        assert!(total > 0.0);
        let plan = c.free_time();
        assert_eq!(plan.len(), 15);
        let j = free_json(&plan);
        assert!(j.starts_with("{\"plans\":[") && j.ends_with("]}"));
    }

    #[test]
    fn lines_cover_every_intent() {
        for i in 0..INTENTS.len() {
            assert!(LINES.iter().any(|l| l.0 == i), "{}", INTENTS[i]);
        }
    }

    #[test]
    fn a_lesson_runs_and_students_differ() {
        let mut c = Classroom::new();
        let mut distinct_total = 0;
        let mut teachings = 0;
        for _ in 0..30 {
            let e = c.step();
            assert_eq!(e.seats.len(), 15);
            let set: std::collections::HashSet<usize> = e.seats.iter().map(|s| s.reaction.state / 4).collect();
            distinct_total += set.len();
            teachings += e.teaching.is_some() as usize;
            let j = event_json(&e);
            assert!(j.starts_with('{') && j.ends_with('}'));
        }
        assert!(distinct_total as f32 / 30.0 >= 1.5, "학생들이 모두 똑같이 반응하면 안 된다");
        assert!(teachings >= 1, "30번 중 한 번은 가르쳐야 한다");
    }

    #[test]
    fn teaching_in_class_sticks() {
        let mut c = Classroom::new();
        for _ in 0..40 {
            let e = c.step();
            if let Some(t) = e.teaching {
                assert_eq!(t.after, t.target, "가르친 직후에는 정답으로 반응해야 한다");
                let again = c.brain.hear(Some(t.student), &e.text);
                assert_eq!(again.state, t.target);
                return;
            }
        }
        panic!("40번 안에 가르치는 장면이 없었다");
    }

    #[test]
    fn friendships_survive_reopen() {
        let dir = std::env::temp_dir().join(format!("rllm-brain-room-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let mut c = Classroom::open(&dir);
        let mut guard = 0;
        while c.affinity().iter().flatten().sum::<f32>() == 0.0 && guard < 40 {
            c.step();
            guard += 1;
        }
        assert!(c.affinity().iter().flatten().sum::<f32>() > 0.0, "함께 하는 행동으로 친밀도가 쌓여야 한다");
        assert!(c.save().expect("저장"));
        let before = c.affinity().to_vec();
        drop(c);
        let again = Classroom::open(&dir);
        assert_eq!(again.affinity(), before.as_slice(), "친밀도가 다시 열어도 남아야 한다");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn user_can_speak_as_president() {
        let mut c = Classroom::new();
        let e = c.say("오늘 다들 고생 많았어요");
        assert!(e.by_user);
        assert!(e.teaching.is_none());
        assert!(event_json(&e).contains("고생"));
        assert!(roster_json(&c).contains("모모"));
    }

    #[test]
    fn json_escapes_quotes() {
        assert_eq!(esc("a\"b\\c\n"), "\"a\\\"b\\\\c\\n\"");
    }
}
