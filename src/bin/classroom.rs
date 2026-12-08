//! PC 에서 교실을 글로 지켜본다.
//!
//!     cargo run --release --bin classroom            # 대통령이 10번 말한다
//!     cargo run --release --bin classroom -- 30      # 30번
//!     cargo run --release --bin classroom -- "오늘 다들 고생 많았어요"   # 내가 대통령이 되어 한마디

use rust_llm_brain::classroom::{Classroom, Event};
use rust_llm_brain::states::state;

fn show(c: &Classroom, e: &Event) {
    println!("\n[{}] 🎩 대통령: \"{}\"", e.tick, e.text);
    println!("    ({})", e.reason);
    let focus: Vec<String> = e
        .focus
        .iter()
        .map(|f| if f.read { format!("[{} {:.0}%]", f.word, f.weight * 100.0) } else { f.word.clone() })
        .collect();
    println!("    읽은 곳: {}", focus.join(" "));
    println!("    옛 뇌였다면(모두 같은 반응): {}", state(e.old_state).name);
    for s in &e.seats {
        let p = &c.brain.personas[s.id];
        let ex: Vec<String> = s
            .reaction
            .experts
            .iter()
            .map(|(x, g)| format!("{}{:.0}%", rust_llm_brain::persona::STYLE_NAMES[*x], g * 100.0))
            .collect();
        println!("    {:<3}({:<5}) → {:<10} {:<10} 전문가 {}", p.name, p.trait_name, state(s.reaction.state).name, s.act.korean(), ex.join("+"));
    }
    if let Some(t) = &e.teaching {
        println!(
            "    ✏️  대통령이 {} 에게 가르침: {} → {}",
            c.brain.personas[t.student].name,
            state(t.before).name,
            state(t.after).name
        );
    }
    if let Some((a, b, _)) = e.bond {
        println!("    🤝 {} 와 {} 가 같은 마음이라 서로 조금 닮아 갔어요", c.brain.personas[a].name, c.brain.personas[b].name);
    }
    for t in &e.together {
        let names: Vec<&str> = t.members().iter().map(|i| c.brain.personas[*i].name).collect();
        let what = match t {
            rust_llm_brain::behavior::Together::HighFive { .. } => "하이파이브",
            rust_llm_brain::behavior::Together::Pat { .. } => "토닥토닥",
            rust_llm_brain::behavior::Together::Dance { .. } => "둘러서서 춤",
        };
        println!("    🤸 {}: {}", what, names.join(" · "));
    }
    println!("    반 분위기: {} · 한 명 판단 {:.0}µs", e.mood, e.infer_us);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    // 화면 미리보기용 기록: classroom --demo docs/demo.js 12
    if args.get(1).map(|a| a == "--demo").unwrap_or(false) {
        let path = args.get(2).cloned().unwrap_or_else(|| "demo.js".into());
        let n: usize = args.get(3).and_then(|a| a.parse().ok()).unwrap_or(12);
        let mut c = Classroom::new();
        let roster = rust_llm_brain::classroom::roster_json(&c);
        let mut events = Vec::new();
        let mut frees = Vec::new();
        for _ in 0..n {
            frees.push(rust_llm_brain::classroom::free_json(&c.free_time()));
            events.push(rust_llm_brain::classroom::event_json(&c.step()));
        }
        std::fs::write(
            &path,
            format!("window.DEMO={{\"roster\":{},\"events\":[{}],\"free\":[{}]}};\n", roster, events.join(","), frees.join(",")),
        )
        .expect("write demo");
        println!("{path} 에 {n}개 장면을 적었어요");
        return;
    }
    let arg = std::env::args().nth(1);
    let mut c = Classroom::new();
    match arg.as_deref().map(|a| a.parse::<usize>()) {
        Some(Err(_)) => {
            let text = arg.unwrap();
            let e = c.say(&text);
            show(&c, &e);
        }
        Some(Ok(n)) => {
            for _ in 0..n {
                let e = c.step();
                show(&c, &e);
            }
        }
        None => {
            for _ in 0..10 {
                let e = c.step();
                show(&c, &e);
            }
        }
    }
}
