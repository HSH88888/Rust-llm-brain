//! 행동 — 표정 다음에 "몸으로 무엇을 할지"를 러스트가 정한다. 화면(Three.js)은 그대로 그리기만 한다.
//!
//! * 혼자 하는 행동: 감정(30종) + 성격(전문가 6명 비율)으로 고른다.
//! * 함께 하는 행동: 하이파이브(같은 기쁜 마음) · 토닥이기(속상한 친구 위로) · 둘러서서 춤(들뜬 셋 이상).
//! * 자유 시간: 성격·기분·친한 정도로 돌아다니기·쉬기·친구 찾아가기·구경하기·놀기를 고른다.

use crate::persona::Persona;
use crate::rng::Rng;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Act {
    Idle,
    Listen,
    Cheer,
    Wave,
    Shy,
    Crossed,
    Curious,
    Hungry,
    Doze,
    Rest,
    Sad,
    Surprise,
    Focus,
    Bow,
    Dance,
    Wary,
    Calm,
    HighFive,
    Pat,
    Comforted,
    Explain,
}

impl Act {
    /// 화면과 주고받는 이름
    pub fn key(self) -> &'static str {
        match self {
            Act::Idle => "idle",
            Act::Listen => "listen",
            Act::Cheer => "cheer",
            Act::Wave => "wave",
            Act::Shy => "shy",
            Act::Crossed => "crossed",
            Act::Curious => "curious",
            Act::Hungry => "hungry",
            Act::Doze => "doze",
            Act::Rest => "slumpRest",
            Act::Sad => "sad",
            Act::Surprise => "surprise",
            Act::Focus => "focus",
            Act::Bow => "bow",
            Act::Dance => "dance",
            Act::Wary => "wary",
            Act::Calm => "calm",
            Act::HighFive => "highfive",
            Act::Pat => "pat",
            Act::Comforted => "comforted",
            Act::Explain => "explain",
        }
    }

    pub fn korean(self) -> &'static str {
        match self {
            Act::Idle => "두리번",
            Act::Listen => "귀 기울이기",
            Act::Cheer => "통통 뛰며 만세",
            Act::Wave => "손 흔들기",
            Act::Shy => "얼굴 가리기",
            Act::Crossed => "팔짱 끼고 고개 돌리기",
            Act::Curious => "갸우뚱",
            Act::Hungry => "배 문지르기",
            Act::Doze => "꾸벅꾸벅",
            Act::Rest => "쿠션에 기대기",
            Act::Sad => "어깨 축",
            Act::Surprise => "깜짝 뒤로",
            Act::Focus => "몰두",
            Act::Bow => "고개 숙여 사과",
            Act::Dance => "춤",
            Act::Wary => "경계",
            Act::Calm => "두 손 모으기",
            Act::HighFive => "하이파이브",
            Act::Pat => "토닥토닥",
            Act::Comforted => "위로받기",
            Act::Explain => "가리키며 가르치기",
        }
    }
}

/// 감정만 보고 고르는 기본 행동
fn base_act(emotion: usize) -> Act {
    match emotion {
        0 => Act::Wave,
        1 | 4 | 6 | 7 => Act::Cheer,
        2 | 16 => Act::Shy,
        3 | 11 | 20 | 21 => Act::Calm,
        5 | 22 => Act::Bow,
        8 => Act::Dance,
        9 | 14 | 19 => Act::Curious,
        10 => Act::Focus,
        12 | 29 => Act::Rest,
        13 => Act::Doze,
        15 => Act::Hungry,
        17 | 18 => Act::Surprise,
        23 => Act::Sad,
        24 | 25 | 26 | 28 => Act::Crossed,
        27 => Act::Wary,
        _ => Act::Idle,
    }
}

/// 감정 + 성격 → 혼자 하는 행동. 강도(variant)가 낮으면 크게 움직이는 행동을 한 단계 누그러뜨린다.
pub fn solo_act(emotion: usize, variant: usize, p: &Persona) -> Act {
    let main = p.main_style();
    let act = base_act(emotion);
    let act = match (main, act) {
        // 활발: 기쁜 일엔 손 흔들기 대신 만세
        (1, Act::Wave) | (1, Act::Calm) if emotion <= 6 || emotion == 20 => Act::Cheer,
        // 느긋: 크게 뛰지 않고 손만 흔든다, 놀라도 갸우뚱
        (4, Act::Cheer) => Act::Wave,
        (4, Act::Surprise) => Act::Curious,
        // 소심: 칭찬·고마움에 얼굴 가리기
        (3, Act::Cheer) | (3, Act::Wave) if matches!(emotion, 4 | 5) => Act::Shy,
        // 호기심: 차분할 때도 두리번 갸우뚱
        (2, Act::Calm) if emotion == 11 => Act::Curious,
        // 깐깐: 들떠도 몰두
        (5, Act::Dance) => Act::Focus,
        (_, a) => a,
    };
    if variant == 0 {
        match act {
            Act::Cheer => Act::Wave,
            Act::Surprise => Act::Curious,
            a => a,
        }
    } else {
        act
    }
}

fn polarity(emotion: usize) -> i32 {
    match emotion {
        0..=8 | 20 => 1,
        21..=29 => -1,
        _ => 0,
    }
}

fn is_hurting(emotion: usize) -> bool {
    matches!(emotion, 22 | 23 | 25 | 29)
}

/// 둘(또는 여럿)이 함께 하는 행동
#[derive(Clone, Debug, PartialEq)]
pub enum Together {
    /// 같은 기쁜 마음 — 굴러가 마주 보고 하이파이브
    HighFive { a: usize, b: usize },
    /// a 가 b 를 토닥인다(b 는 위로받기)
    Pat { a: usize, b: usize },
    /// 둘러서서 춤
    Dance { members: Vec<usize> },
}

impl Together {
    pub fn members(&self) -> Vec<usize> {
        match self {
            Together::HighFive { a, b } | Together::Pat { a, b } => vec![*a, *b],
            Together::Dance { members } => members.clone(),
        }
    }
}

/// 한 번의 말에 대한 반응 장면: 학생마다 행동 + 함께 하는 행동들.
/// `emotions[i]` = (감정, 강도), `bond` = 교감한 두 학생, `teach` = 가르침 받는 학생(대통령이 다가감)
pub fn plan_reactions(
    emotions: &[(usize, usize)],
    personas: &[Persona],
    bond: Option<(usize, usize)>,
    teach: Option<usize>,
    rng: &mut Rng,
) -> (Vec<Act>, Vec<Together>) {
    let n = emotions.len();
    let mut acts: Vec<Act> = (0..n).map(|i| solo_act(emotions[i].0, emotions[i].1, &personas[i])).collect();
    let mut busy = vec![false; n];
    if let Some(t) = teach {
        if t < n {
            busy[t] = true; // 대통령과 이야기하는 중
        }
    }
    let mut together = Vec::new();

    // 1) 교감: 기쁜 마음이면 하이파이브, 속상한 마음이면 서로 토닥
    if let Some((a, b)) = bond {
        if a < n && b < n && !busy[a] && !busy[b] {
            if polarity(emotions[a].0) >= 0 {
                together.push(Together::HighFive { a, b });
                acts[a] = Act::HighFive;
                acts[b] = Act::HighFive;
            } else {
                together.push(Together::Pat { a, b });
                acts[a] = Act::Pat;
                acts[b] = Act::Comforted;
            }
            busy[a] = true;
            busy[b] = true;
        }
    }

    // 2) 위로: 속상한 학생에게 위로하는 마음(21)이거나 다정한 학생이 다가간다(최대 2쌍)
    let mut hurting: Vec<usize> = (0..n).filter(|i| !busy[*i] && is_hurting(emotions[*i].0)).collect();
    rng.shuffle(&mut hurting);
    for h in hurting {
        if together.iter().filter(|t| matches!(t, Together::Pat { .. })).count() >= 2 {
            break;
        }
        let carer = (0..n)
            .filter(|c| *c != h && !busy[*c] && !is_hurting(emotions[*c].0))
            .max_by(|x, y| {
                let s = |c: usize| (emotions[c].0 == 21) as i32 as f32 * 2.0 + personas[c].mix[0];
                s(*x).partial_cmp(&s(*y)).unwrap_or(std::cmp::Ordering::Equal)
            });
        if let Some(c) = carer {
            if emotions[c].0 == 21 || personas[c].mix[0] >= 0.5 {
                together.push(Together::Pat { a: c, b: h });
                acts[c] = Act::Pat;
                acts[h] = Act::Comforted;
                busy[c] = true;
                busy[h] = true;
            }
        }
    }

    // 3) 들뜬 학생이 셋 이상이면 둘러서서 춤(최대 5명)
    let party: Vec<usize> = (0..n).filter(|i| !busy[*i] && matches!(emotions[*i].0, 7 | 8)).take(5).collect();
    if party.len() >= 3 {
        for &i in &party {
            acts[i] = Act::Dance;
            busy[i] = true;
        }
        together.push(Together::Dance { members: party });
    }
    (acts, together)
}

/// 자유 시간에 하는 일
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Free {
    /// 교실을 돌아다닌다
    Wander,
    /// 쿠션·벤치에서 쉰다
    Rest,
    /// 친한 친구에게 간다
    Visit(usize),
    /// 이것저것 구경한다
    Explore,
    /// 친구에게 가서 함께 춤춘다
    Play(usize),
}

impl Free {
    pub fn key(self) -> &'static str {
        match self {
            Free::Wander => "wander",
            Free::Rest => "rest",
            Free::Visit(_) => "visit",
            Free::Explore => "explore",
            Free::Play(_) => "play",
        }
    }

    pub fn with(self) -> Option<usize> {
        match self {
            Free::Visit(j) | Free::Play(j) => Some(j),
            _ => None,
        }
    }
}

/// 자유 시간 계획. `mood[i]` = 지금 기분의 감정 번호, `affinity[i][j]` = 친한 정도(교감·위로로 쌓임)
pub fn plan_free(personas: &[Persona], mood: &[usize], affinity: &[Vec<f32>], rng: &mut Rng) -> Vec<Free> {
    let n = personas.len();
    (0..n)
        .map(|i| {
            let m = personas[i].mix;
            let tired = matches!(mood[i], 12 | 13 | 29);
            let down = matches!(mood[i], 21..=25);
            // 친구 고르기: 친한 정도 + 조금의 우연
            let friend = (0..n)
                .filter(|j| *j != i)
                .max_by(|a, b| {
                    let s = |j: usize| affinity[i][j] + rng_peek(i * 31 + j);
                    s(*a).partial_cmp(&s(*b)).unwrap_or(std::cmp::Ordering::Equal)
                })
                .unwrap_or((i + 1) % n.max(1));
            // 다정: 기분 가라앉은 친구가 있으면 그쪽으로
            let sad_friend = (0..n).find(|j| *j != i && matches!(mood[*j], 21..=25 | 29));
            let w = [
                ("wander", 1.0 + 1.6 * m[1] + 0.4 * m[5]),
                ("rest", 0.3 + 2.2 * m[4] + if tired { 3.0 } else { 0.0 }),
                ("visit", 0.7 + 1.4 * m[0] + 0.8 * m[3] + if down { 1.0 } else { 0.0 }),
                ("explore", 0.4 + 2.4 * m[2]),
                ("play", 0.3 + 1.4 * m[1] + 0.6 * m[2]),
            ];
            let total: f32 = w.iter().map(|x| x.1).sum();
            let mut r = rng.f32() * total;
            let mut pick = "wander";
            for (k, v) in w {
                if r < v {
                    pick = k;
                    break;
                }
                r -= v;
            }
            match pick {
                "rest" => Free::Rest,
                "visit" => Free::Visit(if m[0] >= 0.5 { sad_friend.unwrap_or(friend) } else { friend }),
                "explore" => Free::Explore,
                "play" => Free::Play(friend),
                _ => Free::Wander,
            }
        })
        .collect()
}

/// 같은 입력엔 같은 값(친구 고르기의 작은 우연)
fn rng_peek(seed: usize) -> f32 {
    let mut r = Rng::new(seed as u64 * 2654435761 + 17);
    r.f32() * 0.6
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::persona::roster;

    #[test]
    fn personality_changes_the_body_language() {
        let r = roster();
        // 신남·많이: 활발 루루는 만세, 느긋 두두는 손 흔들기
        assert_eq!(solo_act(7, 2, &r[1]), Act::Cheer);
        assert_eq!(solo_act(7, 2, &r[8]), Act::Wave);
        // 칭찬(뿌듯함): 소심 보리는 얼굴 가리기
        assert_eq!(solo_act(4, 2, &r[3]), Act::Shy);
        // 투덜거림은 팔짱, 졸림은 꾸벅꾸벅
        assert_eq!(solo_act(28, 1, &r[6]), Act::Crossed);
        assert_eq!(solo_act(13, 1, &r[4]), Act::Doze);
    }

    #[test]
    fn interactions_never_double_book_a_student() {
        let r = roster();
        let mut rng = Rng::new(3);
        // 모두 시무룩/신남 섞인 장면
        let emo: Vec<(usize, usize)> = (0..15).map(|i| if i % 3 == 0 { (23, 1) } else if i % 3 == 1 { (7, 2) } else { (21, 1) }).collect();
        let (acts, together) = plan_reactions(&emo, &r, Some((1, 4)), Some(2), &mut rng);
        assert_eq!(acts.len(), 15);
        let mut seen = std::collections::HashSet::new();
        for t in &together {
            for m in t.members() {
                assert!(seen.insert(m), "한 학생이 두 가지 함께 행동에 들어가면 안 된다");
                assert_ne!(m, 2, "가르침 받는 학생은 대통령과 이야기 중");
            }
        }
        assert!(together.iter().any(|t| matches!(t, Together::HighFive { a: 1, b: 4 })));
        assert!(together.iter().any(|t| matches!(t, Together::Pat { .. })), "속상한 학생을 누군가 위로해야 한다");
        assert!(together.iter().any(|t| matches!(t, Together::Dance { .. })));
    }

    #[test]
    fn sad_bond_becomes_mutual_comfort() {
        let r = roster();
        let mut rng = Rng::new(1);
        let emo = vec![(23, 1); 15];
        let (acts, together) = plan_reactions(&emo, &r, Some((5, 6)), None, &mut rng);
        assert_eq!(together[0], Together::Pat { a: 5, b: 6 });
        assert_eq!(acts[6], Act::Comforted);
    }

    #[test]
    fn free_time_follows_personality() {
        let r = roster();
        let mood = vec![11usize; 15];
        let aff = vec![vec![0.0f32; 15]; 15];
        let mut rest_sleepy = 0;
        let mut rest_lively = 0;
        let mut explore_curious = 0;
        for s in 0..200 {
            let mut rng = Rng::new(s);
            let plan = plan_free(&r, &mood, &aff, &mut rng);
            rest_sleepy += (plan[4] == Free::Rest) as usize; // 나나
            rest_lively += (plan[1] == Free::Rest) as usize; // 루루
            explore_curious += (plan[2] == Free::Explore) as usize; // 코코
            for (i, f) in plan.iter().enumerate() {
                if let Some(j) = f.with() {
                    assert_ne!(i, j);
                }
            }
        }
        assert!(rest_sleepy > rest_lively * 3, "{rest_sleepy} vs {rest_lively}");
        assert!(explore_curious > 50, "{explore_curious}");
    }

    #[test]
    fn friends_are_visited() {
        let r = roster();
        let mood = vec![11usize; 15];
        let mut aff = vec![vec![0.0f32; 15]; 15];
        aff[3][9] = 5.0;
        let mut hits = 0;
        for s in 0..100 {
            let mut rng = Rng::new(s);
            if let Free::Visit(j) | Free::Play(j) = plan_free(&r, &mood, &aff, &mut rng)[3] {
                hits += (j == 9) as usize;
            }
        }
        assert!(hits > 20, "{hits}");
    }
}
