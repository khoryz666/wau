# User flow

How a student moves through Wau. Every screen is at most three taps from a tab (UX-01), and the
main path is the left column: sign up, get a course, study through Today.

```mermaid
flowchart TD
    A([Open Wau]) --> B{Signed in?}
    B -- No --> W[Welcome: sign up or sign in]
    W --> T
    B -- Yes --> T[Today]

    T --> C0{Has a course?}
    C0 -- No --> E1[Try the sample course]
    C0 -- No --> E2[Add my own course]
    C0 -- No --> E3[Join with a share code]
    E1 --> BUILD
    E2 --> NC[New course: title, type, exam date]
    NC --> UP[Upload notes and past papers]
    UP --> BUILD[Build course map job]
    E3 --> MAP

    BUILD -->|done| MAP[Course map: big problem, modules, concepts]
    BUILD -->|failed| UP

    C0 -- Yes --> PLAN[Plan session: 2, 5 or 15 minutes]
    PLAN --> S[Session runner]
    S -->|review| R[Review question]
    S -->|new concept| BITE
    R --> S
    S -->|all items done| SD[Session summary] --> T

    MAP --> BITE
    subgraph Bite [Bite flow]
        direction LR
        H[Hook: guess first] --> RL[Reel] --> RD[Short text] --> CK[Recall check]
    end
    CK -->|optional| TB[Teach-back: explain it]
    CK --> NX{Next concept?}
    NX -- Yes --> BITE
    NX -- No --> MAP

    MAP --> EX[Mock exam: quiz, midterm or final]
    EX --> RES[Results]
    RES --> FIX[Fix: re-explanation and fresh question]
    FIX --> RES
    RES --> MAP

    CK -. wrong answer .-> MEM[(Learner memory)]
    RES -. wrong answers .-> MEM
    TB -. weak explanation .-> MEM
    MEM -. shapes next bites and questions .-> BITE
```

## Spaced review loop

```mermaid
flowchart LR
    A[Answer a question] --> B{Correct?}
    B -- Yes --> C[Interval grows: 1, 3, then x ease days]
    B -- No --> D[Due again in 10 minutes, ease drops]
    C --> E[Capped at half the days left before the exam]
    D --> F[Misconception saved to memory]
    E --> G[Due date]
    F --> G
    G --> H[Today puts due reviews first]
    H --> A
```
