# Topics: every class we could teach, and what goes in it

Written 2026-12-31, to plan the classes after 101 Software Development Fundamentals. **The topics are proposed.** The owner approves them per class before any are
written (`CURRICULUM.md`, 3.7). What is decided already is at the end. 101 itself is decided and lives in `CURRICULUM.md`, 3.0.

- **List 1** has the large categories, as classes.
- **List 2** has the key topics of each class.
- After that: ideas that run through every class, what we compared with, what our plan was missing, and what to build first.

## How classes are numbered

The hundreds are the level and the last digit is the subject, as decided on 2026-12-30. So 202, 302 and 402 are the same subject, each time harder.

| Level | Meaning | Expects |
|---|---|---|
| 100 | A start, from nothing | Typing and simple sums |
| 200 | The foundations of a subject | 101 |
| 300 | Building real, larger things | One or more 200 classes, named per class |
| 400 | How it works underneath, or a specialty | One or more 300 classes |

| Last digit | Subject |
|---|---|
| 0 | Math |
| 1 | Programming and design |
| 2 | Data structures and algorithms |
| 3 | Working together, and shipping software |
| 4 | The web and interfaces |
| 5 | Computers and operating systems |
| 6 | Databases and networks |
| 7 | Data analysis and machine learning |
| 8 | Games and graphics |
| 9 | Security |

## The matrix (proposed 2026-12-31)

Asked for by the owner: subjects as columns, levels as rows. **When it's agreed, List 1 and List 2 below change to match it.** Until then they show the older division.
A class **builds on** the one above it in its column, and on others where named. That's advice about what helps, not a lock: nobody is kept out of a class.
A number whose middle digit is 1, such as 315 (2 in Infrastructure, such as 320), is a second class of the same subject and level.

Decided or asked by the owner the same day: one class in a cell, and a column splits in a row that has two; light colors for the subjects, listed at the top with a short description; it
goes on the About page or on a page of its own. The owner has a draft of that page, with descriptions and what each class builds on.

| Level | 1 Software Engineering | 2 Algorithms and math | 3 Release Engineering | 0 Infrastructure | 5 Systems |
|---|---|---|---|---|---|
| **100** | 101 Software Development Fundamentals | | 103 Version Control | | |
| **200** | 201 Object-Oriented Design | 202 Data Structures and Algorithms / 212 Math for Programmers (was 210) | 203 CI/CD | 210 Containers and Images | 205 C, Memory and Assembly |
| **300** | 301 Software Architecture / 311 Compilers and Interpreters | 302 Algorithm Design | 303 Production Operations | 310 Cloud Computing / 320 Infrastructure as Code | 305 Operating Systems / 315 Networks |
| **400** | 401 System Design | 402 Theory of Computation | | 410 Platform Engineering / 420 Cloud Cost Management | 405 Concurrent and Parallel Computing |

| Level | 4 Web Development | 6 Persistence | 8 Game Development | 7 Data and AI |
|---|---|---|---|---|
| **100** | 104 Web Pages | | | |
| **200** | 204 Web Apps / 214 Interface Design | 206 Relational Databases | 208 Game Programming / 218 Game Design | 207 Data Analysis |
| **300** | 304 Servers and APIs / 314 Front-End Frameworks | 306 Database Design / 316 NoSQL and Object Storage | 308 Game Systems / 318 Graphics and Simulation | 307 Machine Learning / 317 Data Engineering |
| **400** | 404 Distributed Computing | 406 Database Internals | 408 Game Engine Development / 418 Multiplayer Games | 407 Deep Learning / 417 AI Engineering |

**404 Distributed Computing** replaces "Web at Scale", a vague name, and takes in 415 Distributed Systems, which covered much of the same.

**The Release Engineering column** (the owner's choice, 2026-12-31; "Working together" put too much weight on pull requests, and versioning matters for many other reasons):
- **103 Version Control:** each concept is explained on its own first, then in Git, the industry standard. Basic command line; history, and going back; finding the change that caused a bug
  (bisect); branches; tags and version numbers; conflicts, pull requests, reviews (also of code written by AI) and conventions as one chapter.
- **203 CI/CD:** packages, builds, linting and tests on every change, what must pass before merging; preview versions, automatic releases, undoing a bad one.
- **303 Production Operations:** feature flags, gradual releases, logs, metrics and alerts, outages.

**Side courses, outside the grid** (the owner, 2026-12-31): Security Engineering, and Object-Oriented Programming in Java (was 211). Both were misfits in the columns.

**Testing has no class of its own** (the owner, 2026-12-31). Every class asks "How do we test this?", and the matrix page has an answer for each one.

The picture for it: **black boxes inside larger black boxes, like Russian dolls.** Each box has a mold that matches its spec, which is its tests. The box fits its mold when it behaves as the spec
says, and the mold never looks inside. Boxes go into a larger box with a mold of its own, up to the entire system.

| The box | Its mold | Class |
|---|---|---|
| A function | Unit tests: input and expected result | 101 |
| An object | Unit tests, only through its public methods | 201 |
| Modules together | Integration tests across a border, with stand-ins for what lies beyond it | 301 |
| A program and its database | Tests with a real database that is thrown away afterwards | 206 |
| A service | Contract tests; stand-ins (mocks) for the other services | 401 |
| The entire system | End-to-end tests by automated QA; smoke tests: does it start, and do the most important things work? | 401 |

- **401 System Design is where this comes together:** its final project gives every box a spec and a mold, up to automated QA of the entire system.
- **Small molds don't replace large ones.** Every part can fit its own mold while the whole fails, because the parts misunderstand each other. So each size needs its own tests: many small, few large.
- **Mocking whole systems is taught in 401, not in Persistence.** A real database is easy to start for a test, and a mocked one hides mistakes in the SQL. Another
  team's service often can't be started, so there a stand-in is needed. It must pass the same contract tests as the real service, or it slowly stops matching it.
- 203 runs all of these on every change, and 303 repeats the smoke tests after each release.

**One skill grows through the Software Engineering column:** choosing the parts (the owner, 2026-12-31).

| Class | What is divided | The question |
|---|---|---|
| 101 | Nothing yet | How do I test something from the outside? |
| 201 Object-Oriented Design | A small program into objects | Which objects should exist, and what does each hide? |
| 301 Software Architecture | A large program into modules | Where are the borders, and what may depend on what? |
| **401 System Design** | A product into services | Which services should exist, who owns which data, and how do they talk? |

**401 System Design:** one service or many; splitting by business area; contracts between services; waiting for an answer or sending a message; estimating load; planning for threats; boxes and
their molds, up to the entire system (above); writing down decisions. Final project: a real product, broken down on two sheets of paper, with a spec and tests for every box. 401 decides where to cut, 404 teaches what happens once the parts are on different computers.

**The Game Development column**

| Class | Topics |
|---|---|
| **208 Game Programming** | The loop, input, scenes, collisions, animation, sound, with Lasse Engine |
| **218 Game Design** | Rules; goals; levels; difficulty; feedback to the player; watching people play |
| **308 Game Systems** | Dialogue; inventory; quests; combat; saving; balancing the numbers, with a notebook |
| **318 Graphics and Simulation** | Cameras; shaders; particles; physics; finding a path; characters that decide for themselves |
| **408 Game Engine Development** | Nodes; collision; drawing order; assets; WebAssembly; an editor |
| **418 Multiplayer Games** | Who decides what's true; keeping players in step; hiding delay; preventing cheating |

**The Data and AI column**

| Class | Topics |
|---|---|
| **207 Data Analysis** | Collecting and cleaning; notebooks; charts; averages and spread; comparing groups; how charts mislead |
| **307 Machine Learning** | Predicting and sorting into groups; training and test data; overfitting; measuring a model; fairness |
| **317 Data Engineering** | Pipelines; warehouses; streams; schedules; checking quality; where data came from |
| **407 Deep Learning** | Neural networks; how they learn; embeddings; transformers; a tiny language model |
| **417 AI Engineering** | Language models in a product: context; tools and MCP; agents; evals; cost; prompt injection. RAG as a full chapter: splitting documents, word and vector search together, ranking, who may see what, measuring the search apart from the answer |

**Indexes** are in four classes: their data structures in 202; setting them up in 306 (which columns, their order, query plans, the cost when writing); vector indexes in 316 (the most similar items, exactness
against speed, HNSW and IVF, a vector database or pgvector); on disk in 406.

402 Theory of Computation is for reference, and written last.

**405 and 404 are a pair** (the owner, 2026-12-31): 405 is one computer doing many things at once (threads, locks, atomics, processor caches, profiling, WebAssembly); 404 is many computers working as
one system, without shared memory, where parts fail. 404 stays under Web Development.

**Persistence** (the owner, 2026-12-31; was Databases), as it's more than databases:

| Class | Topics |
|---|---|
| **206 Relational Databases** | Tables, keys, relations, SQL; saving from a program; SQL injection; an ORM, and what it hides |
| **306 Database Design** | Normalization; constraints; transactions and isolation; locks; indexes; query plans; migrations; backups |
| **316 NoSQL and Object Storage** | Files, blocks and objects; blob stores (S3): keys, versions, signed links, lifetimes; document, key-value, wide-column and graph databases; caches in memory (Redis): expiry, stale data; search indexes; consistency; choosing one |
| **406 Database Internals** | Pages and B-trees; log-structured storage; recovery logs; joins; the query planner; column stores; building a small key-value store |

A cache in memory may lose its data, so it isn't persistence in the strict sense. It's in 316 because it sits in front of a store, and choosing between them is one decision.

**Security has no column** (the owner, 2026-12-31): each part is taught where it's used. Security Engineering is a side course, below the grid.

| Class | Security in it |
|---|---|
| 101 | Checking input |
| 103 | Keeping secrets out of the history |
| 203 | Unsafe packages; secrets in a pipeline; who may release |
| 204 | Why the client can't be trusted; cross-site scripting (XSS); what CORS allows and blocks |
| 205, 305 | Buffer overflows; permissions; keeping programs apart |
| 206 | SQL injection; accounts with only the rights they need |
| 304 | **Authentication (authn):** password hashing, sessions, bearer tokens and JWT, OAuth and OpenID Connect, passkeys. **Authorization (authz):** roles, scopes, owning a record. Forged requests (CSRF); setting up CORS; content security policy; limiting requests |
| 310, 320 | IAM; security groups, the cloud's firewalls; encryption; secrets outside the code |
| 315 | Firewalls; private networks; encryption, signatures and certificates (TLS) |
| 303 | What to do after a break-in |
| 407, 417 | Private data in training; prompt injection |
| 401 | Threat modeling, as part of designing a system |
| 304's final project | Break into an app with weak spots, repair it, and prove that the repair works |
| Side course: Security Engineering | How defenses work together; finding and reporting weak spots; tricking people; privacy and law |

**315 Networks has a chapter on the path between two computers** (the owner, 2026-12-31): routing and private addresses (NAT); firewalls; VPNs and tunnels; proxies and reverse proxies; load balancers,
by connection or by request. Each one answers the same questions: where does it sit on the path, what can it see, and what does it change? 310 builds the same path in the cloud, with VPC peering. 404
uses load balancers for many servers.

**Visitors may see the grid of all classes, and the same classes stacked on the front page** (the owner, 2026-12-31; at first both were for us only). They come out with the new front page.

**The Infrastructure column** (the owner, 2026-12-31: separate from Release Engineering, and spending gets a whole class). Its numbers end in 0, so they start at 10.

| Class | Topics |
|---|---|
| **210 Containers and Images** | Linux basics; images and containers; Dockerfiles, layers and small images; registries; several containers together; machine images with Packer; image or container? |
| **310 Cloud Computing** | Each concept first, then AWS, with the names in Azure and Google Cloud: identity and permissions (IAM); servers (EC2); storage (S3); private networks (VPC): subnets, route tables, security groups, peering, transit gateways, private endpoints, VPN to an office; managed databases (RDS); functions (Lambda); content delivery (CloudFront); who is responsible for what |
| **320 Infrastructure as Code** | Terraform: resources, plan and apply, state, modules, environments; changes made by hand (drift); secrets; checks in CI; CloudFormation beside it |
| **410 Platform Engineering** | Kubernetes; scaling; several regions and accounts; backups and recovering from disasters; tools that help other teams ship |
| **420 Cloud Cost Management** (FinOps) | How prices work; a tagging plan, and enforcing it; tracking per team, product and customer; reading and analyzing a bill; budgets, alerts and forecasts; unusual costs; reservations and savings plans; cutting waste; cost as part of a design |

Real cloud work needs an account and a credit card, and the Academy promises that neither is needed. So exercises run in the browser (find the mistake in a policy, read a plan, analyze a bill); using
a real account is optional, and starts with a budget alert.

**205 is about memory and machine code, not hardware.** It teaches enough C to use memory directly, and assembly to read. Logic gates and how a processor steps through instructions get one
chapter. Building circuits stays out.

### The web column in depth

| Class | Builds on | Chapter | Topics |
|---|---|---|---|
| **104 Web Pages** | 101, chapters 1 to 3 | HTML | Elements; headings, links and images; lists and tables; forms; meaning, not looks; accessibility from the start |
| | | CSS | Selectors; the box model; colors and type; flexbox and grid; different screen sizes; which rule wins |
| | | JavaScript on a page | The page as a tree (DOM); events; changing the page; reading a form |
| | | Putting it online | Files and addresses; static hosting; developer tools |
| **204 Web Apps** | 104, 201 | Client and server | What runs where; requests and responses; status codes; JSON; why the client can't be trusted |
| | | Waiting | The event loop; promises and `await`; loading and errors; race conditions |
| | | Single-page apps | State; drawing from state; components; routes; one page or many; first by hand, then the same app in React |
| | | Saving | Storage in the browser; using an API; offline |
| **304 Servers and APIs** | 204, 206 | A server | Routes; handlers; checking input; errors; configuration and secrets |
| | | APIs | Resources and methods (REST); versions; pages of results; limits; documentation; GraphQL, briefly |
| | | Who are you? (authentication, authn) | Passwords and hashing; sessions and cookies; tokens; signing in with another account (OAuth); passkeys |
| | | What may you do? (authorization, authz) | Roles and permissions; checking on the server, every time; owning a record |
| | | Keeping it safe | Injection; cross-site scripting; forged requests; CORS; content security policy |
| **314 Front-End Frameworks** | 204 | Why frameworks exist | Keeping the page in step with the state; what 204's hand-made app had to do itself |
| | | The same app four times | React, Vue, Angular and Svelte: components, state, props, events; what each one leaves to you |
| | | How they work inside | Virtual DOM; signals; compiling components; building a very small framework |
| | | Larger front ends | Routing; shared state; testing components; server rendering (Next.js, Nuxt); choosing one for a project |
| | | Smaller and faster | Bundling; minified JavaScript; leaving out unused code; compression (gzip, Brotli); images; loading only what is needed |
| **404 Distributed Computing** | 304, 315, 306 | Close to the user | Caches and out-of-date copies; content delivery networks; edge nodes; running code at the edge |
| | | Many servers | Load balancing; servers that keep no state; queues; live connections (WebSockets); measuring real users |
| | | Copies of data | Replication; splitting data; consistency; what you give up when the network breaks |
| | | When parts fail | Timeouts and retries; doing something twice safely; agreement between computers; clocks |

## List 1: the classes

| Class | Name | What someone can do afterwards | Needs | Similar classes |
|---|---|---|---|---|
| **101** | Programming | Write small programs from a spec, test them, and fix them | - | MIT 6.100A, Harvard CS50 (first weeks) |
| **201** | Objects and Design | Build a program from parts that are easy to test and change | 101 | MIT 6.1010, 6.1020 |
| **211** | A Second Language: Java | Carry what they know to another language, and prepare for the AP exam | 101; 201 helps | AP Computer Science A, MIT 6.9560 |
| **301** | Software Architecture | Design a large system in parts, and explain the choices | 201, 203 | MIT 6.1040, Berkeley CS 169A |
| **311** | How Languages Work | Build a small language, and see most differences between languages as choices in its parser, compiler and runtime | 201; trees from 202 help | MIT 6.1100, 6.1120, Berkeley CS 164 |
| **202** | Data Structures and Algorithms | Pick the right structure, and say how a program slows down as data grows | 201 | MIT 6.1210, Berkeley CS 61B |
| **302** | Algorithm Design | Solve new problems with known methods, and argue that the answer is right | 202, 210 | MIT 6.1220, Berkeley CS 170 |
| **402** | Theory of Computation | Know what computers can't do, and what they can't do quickly | 302 | MIT 6.1400, Berkeley CS 172 |
| **203** | Coding with Others | Work in a shared repository: branches, reviews, conventions, automatic checks | 101 | MIT's Missing Semester, 6.102's Git lessons |
| **303** | Shipping and Running Software | Release software, watch it run, and repair it when it fails | 203, 204 | Missing Semester (shipping code), CS50 Web (CI/CD) |
| **204** | Web Development | Build a web app with pages, a server and saved data | 201 | MIT 6.4500, 6.9620, CS50 Web |
| **304** | Interface Design | Design for real people, and test it with them | 204 | MIT 6.4500, Berkeley CS 160 |
| **205** | How Computers Work | Follow a program down to memory and the processor | 101 | MIT 6.1903, 6.1910, Berkeley CS 61C |
| **305** | Operating Systems | Know what runs a program, and let two threads share data safely | 205 | MIT 6.1810, Berkeley CS 162 |
| **405** | Advanced Systems and Concurrency | Build software that does many things at once, correctly and fast | 305, 202 | MIT 6.1060, 6.5080 |
| **206** | Databases | Design tables, ask questions of them, and keep data correct | 201 | Harvard CS50 SQL, MIT 6.5830, Berkeley CS 186 |
| **306** | Networks and Distributed Systems | Build systems on several computers that survive failures | 204, 206 | MIT 6.1800, 6.5840, Berkeley CS 168 |
| **307** | Data Analysis | Answer questions with data, test the answer, and show it honestly | 201, 210 | MIT 6.100B, 6.C35, Berkeley CS C100 |
| **407** | Machine Learning | Train, judge and use models, and know their limits | 307 | MIT 6.3900, Berkeley CS 189 |
| **208** | Game Development | Build a 2D game: loop, input, scenes, collisions, animation | 201 | MIT 6.4570, Harvard CS50 2D |
| **308** | Graphics and Simulation | Draw and move things with math, and make worlds that act on their own | 208, 210 | MIT 6.4400, Berkeley CS 184 |
| **309** | Security | Find weaknesses in software, and build it so that they aren't there | 204, 205 | MIT 6.1600, Berkeley CS 161 |
| **210** | Math for Programmers | Use logic, counting, chance and vectors in programs | 101 | MIT 6.1200, 6.3700, Berkeley CS 70 |

211 and 311 end in 1 because they are about programming. "Needs" is our own choice, and often lighter than what the college asks for.

## List 2: the key topics

**Key** topics are what the class is for. **Then** topics go deeper, and can wait or be left out. Codes such as `D6` are topics that `CURRICULUM.md`
already describes. Each chapter would end with a milestone, as in 101; a class gets a larger one at the end.

### 101 Programming (decided)

| Chapter | Key topics |
|---|---|
| 1 First steps | Editor; errors; variables; comparing and logic; `if` and `switch`; loops |
| 2 Strings and arrays | Strings; arrays; arrays of arrays; objects; null, undefined and NaN |
| 3 Types and functions | Types; unions; optional values; what types can't check; inputs and results; types for functions; scope; writing test cases |
| 4 Interfaces and objects | Maps; interfaces; the shape of your data; read-only data; functions inside objects; many objects of one kind; private insides; testing from the outside |
| 5 Reading and debugging | Error messages; finding a bug step by step, by printing values; the debugger; unfamiliar code |
| 6 Two larger games | Making a copy (`D6`); tic-tac-toe; Snake |

### 201 Objects and Design

| Chapter | Key | Then |
|---|---|---|
| Small, clear functions | Good names, one job per function (`B1`); breaking a problem down (`B2`); pure functions and side effects (`B3`); repetition; code smells; refactoring | Comments that say why |
| Data that is shared | References (`M3`); pass by value or reference; shared data, and copying data inside data; equality (`D7`); taking values apart (`D8`); Set, Map and Record (`D10`) | What copying costs (`M4`); immutable data |
| Functions as values | Functions as values (`F7`); closures (`F8`); `map`, `filter`, `reduce` (`D9`); recursion (`F9`); data inside data | Iterators and generators; functional style; composing functions |
| Promises between parts | Specifications: requires and gives back; throwing and catching errors; failing early; files, import and export | Designing a spec: how much to promise; assertions |
| Objects in depth | Abstraction; invariants; changing the inside and keeping the outside; interfaces; polymorphism; composition; inheritance and its best practices; generic types | Abstract classes; static members; type guards; substitution (any subtype works in place of its parent) |
| Testing and design | Tests first; black box and white box; table-driven tests; stand-ins; first patterns: strategy, state, observer, command, factory | Golden data sets; property tests; coverage; more patterns: adapter, decorator, composite, iterator |
| **Choosing the outside** | Which objects should exist; how large each is; how much it hides; how it depends on others (coupling and cohesion); whether it can be tested from the outside (testing seams); comparing two designs for the same program | SOLID; changing a border that turned out wrong |

### 211 A Second Language: Java

| Chapter | Key | Then |
|---|---|---|
| From TypeScript to Java | Fixed types; `int` and `double`; classes everywhere; `String` methods; `ArrayList`; reading documentation | Compiling and running; packages |
| For the AP exam | Creating classes; 2D arrays; searching and sorting; reading text files; tracing recursion; writing code by hand | Past exam questions |
| Languages compared | What is the same everywhere; what Java's compiler checks that TypeScript's doesn't | Reading a little Python and C (why they differ is in 311) |

### 301 Software Architecture

| Chapter | Key | Then |
|---|---|---|
| **Breaking big problems down** | Stating a problem on two sheets of paper; dividing until each part fits; checking that the parts solve the whole; where to cut: hiding what is hard or likely to change; size, inner complexity, relationships and testing as guides | Descartes, Peck, Mills and Parnas on the same idea |
| From a goal to a spec | Requirements from users; functional and quality requirements; use cases and user stories; what is not included; decision records; splitting a goal into specs | Estimating; risks; product discovery |
| Dividing a system | Layers; modules and their borders; dependencies and their direction; client and server; events; model, view and controller; plugins | Pipes and filters; hexagonal architecture; domain-driven design; monolith or services |
| Interfaces for other programmers | API design; consistent names and errors; contracts; versions and compatibility | Hyrum's law: people depend on everything they can see; deprecating |
| Living with a large codebase | Reading a large system; technical debt; large refactorings in small steps; legacy code; diagrams that help; several repositories or one | Build systems; feature flags; migrating data |
| Quality in the large | How all tests fit together: what to test at which border; integration and end-to-end tests; test plans; reliability; what to log | Formal specifications; model checking |

### 311 How Languages Work

Parsers, transpilers and compilers (the owner's direction, 2026-12-31). There is no tour of languages: each chapter builds one stage, and shows how languages
chose differently there. One small language grows through the class, such as a drawing language with `forward 10` and `right 90`.
Our own tools are the real examples: TypeScript becomes JavaScript on every Run, and the engine's core is compiled to WebAssembly.

| Chapter | Key | How languages differ here | Then |
|---|---|---|---|
| From text to a tree | Splitting into tokens; grammars; parsing; syntax trees; error messages that help | Braces or indentation; whether `;` is needed; `&&` or `and` | Parser generators; macros |
| Running the tree | Interpreters; variables and scope from the inside; functions and closures | Passing values or references; what counts as true | Lazy evaluation |
| From one language to another | Transpilers; changing a tree; writing code from a tree; source maps | TypeScript to JavaScript; new syntax for old browsers | Formatters and linters, which use the same tree |
| Checking before running | How a type checker works; working out types | Static or dynamic types; null allowed or not | Generics from the inside; ownership |
| Down to the machine | Bytecode and virtual machines; compilers; just in time; WebAssembly | Interpreted, compiled or in between: Python, C, Java, JavaScript | Optimization |
| While it runs | Stack and heap; garbage collection | Collected (JavaScript, Java), by hand (C), or by ownership (Rust) | Reference counting |

### 202 Data Structures and Algorithms

| Chapter | Key | Then |
|---|---|---|
| How fast is it? | Counting steps; Big O; best, worst and average; time or space; measuring | Amortized cost; Omega and Theta |
| Searching and sorting | Linear and binary search; insertion and selection sort; merge sort; quicksort; comparing with your own rule; stable sorting | Counting and radix sort; the limit for sorting by comparing |
| Lines of data | How arrays grow; linked lists; stacks; queues and deques | Ring buffers; sentinels |
| Hashing | Hash functions; hash tables; collisions; sets and maps from the inside | Rehashing; Bloom filters |
| Trees | Binary trees; search trees; walking a tree; heaps and priority queues; tries | Balanced trees; B-trees; disjoint sets |
| Graphs | Storing a graph; breadth-first and depth-first search; shortest path (Dijkstra); ordering by dependency | A*; minimum spanning trees |

### 302 Algorithm Design

| Chapter | Key | Then |
|---|---|---|
| Ways to solve a problem | Brute force; divide and conquer; greedy; backtracking; dynamic programming; remembering answers | Branch and bound; reducing one problem to another |
| Showing that it's right | Loop invariants; proof by induction; recurrences | Lower bounds |
| Games and search | Minimax; pruning; heuristics; A* | Monte Carlo tree search |
| Harder graphs and strings | Shortest paths with negative costs; network flow; matching text | Suffix arrays; geometry; number algorithms |
| When exact is too slow | Randomized algorithms; approximation; sampling | Streaming; parallel algorithms |

### 402 Theory of Computation

| Chapter | Key | Then |
|---|---|---|
| Simple machines | Finite state machines; regular expressions; what they can't do | Pushdown machines; context-free languages |
| What can be computed | Turing machines; the halting problem; reductions | Lambda calculus; the Church-Turing thesis |
| What can be computed quickly | P and NP; NP-complete problems; what to do with one | Space; randomness; quantum computing |

### 203 Coding with Others

| Chapter | Key | Then |
|---|---|---|
| Version control | Commits and history; reading a diff; undoing a change; branches and merging; conflicts; finding when a bug arrived | Rebasing; tags; how git stores data |
| Reviewing | Reviewing a pull request; giving and taking comments; small changes; issues; reviewing code written by AI | Review checklists |
| Conventions | Formatting; linting, and why it warns about code that runs; naming rules; a style guide; documentation and a readme | Writing a lint rule |
| Tools | The command line; files and paths; packages and dependencies; semantic versions; build scripts; environment variables | Shell scripts; regular expressions; remote computers |
| Automatic checks | Continuous integration; checks before a commit; test coverage | Flaky tests; fast builds |
| Being on a team | Asking good questions; planning work; writing for others; pair programming; open source and licenses | Conflict; roles; estimates |

### 303 Shipping and Running Software

| Chapter | Key | Then |
|---|---|---|
| Releasing | Builds that can be repeated; environments; configuration and secrets; continuous deployment; rolling back; feature flags | Packaging and publishing; gradual releases |
| Where it runs | Servers and hosting; containers; the cloud; content delivery networks; cost | Orchestration; infrastructure as code; serverless |
| Knowing what it does | Logs; metrics; traces; health checks; alerts; error reports | Audit trails; where data came from; service goals and error budgets |
| When it fails | Finding the cause; incidents and reports without blame; backups and restoring; retries and timeouts | Load tests; breaking things on purpose |

### 204 Web Development

| Chapter | Key | Then |
|---|---|---|
| Waiting | Callbacks and the event loop; promises and `await`; running tasks together; errors while waiting; race conditions | Canceling; workers; streams |
| Pages | HTML; CSS and layout; the page as a tree; events; forms; different screen sizes; accessibility basics | Web components; animation; performance |
| Interfaces with state | One source of truth; drawing from state; components; routes | A framework such as React; server rendering |
| Browser and server | Requests and responses; HTTP; JSON; checking data from outside; building an API; saving in the browser | GraphQL; WebSockets; caching |
| People and safety | Logins and sessions; permissions; cookies; never trusting input; personal data; putting it online | Signing in with another account; offline apps |

### 304 Interface Design

| Chapter | Key | Then |
|---|---|---|
| Understanding people | You are not the user; interviews and watching; user stories; what people notice and remember | Surveys; personas |
| Designing | Sketches and prototypes; layout, type and color; feedback and errors; consistency; undo | Design systems; motion; sound |
| For everyone | Contrast; keyboard and screen readers; captions; languages and formats | Assistive technology; standards (WCAG) |
| Checking a design | Usability tests; reviewing with rules of thumb; measuring | Comparing two versions; dark patterns and why to avoid them |

### 205 How Computers Work

| Chapter | Key | Then |
|---|---|---|
| Everything is a number | Bits and bytes; binary and hexadecimal; negative numbers; decimals and why 0.1 + 0.2 isn't 0.3; text and Unicode; pictures and sound as numbers | Bit operations; compression |
| Memory | Memory and addresses (`M1`); pointers, shown in C (`M2`); stack and heap; what copying costs (`M4`) | Allocating and freeing; memory layout of objects |
| The processor | Logic gates; adding with gates; registers; instructions; assembly, to read; from source code to machine code | Building a small processor; pipelines |
| Fast and slow memory | Caches; why order matters; disk and network next to memory | Cache coherence; graphics processors |

### 305 Operating Systems

| Chapter | Key | Then |
|---|---|---|
| What an operating system does | Programs and processes; system calls; permissions; starting and stopping a program | Device drivers; interrupts |
| Memory and files | Virtual memory; stack and heap of a process; files and folders from the inside | Paging; file systems that survive a crash |
| Sharing the processor | Threads; switching between them; scheduling; processes or threads | Priorities; fairness |
| Sharing data | Race conditions; critical sections; the mutex; deadlock, and how to avoid it; passing messages instead | Semaphores; condition variables |
| Keeping programs apart | Isolation; virtual machines; containers | How a browser separates pages |

### 405 Advanced Systems and Concurrency

| Chapter | Key | Then |
|---|---|---|
| Coordinating threads | Kinds of locks: mutex, read-write lock, spin lock, semaphore; condition variables; one large lock or many small ones; producer and consumer | Monitors; barriers |
| Without locks | Atomic operations; compare and swap; data that never changes; actors and channels | Lock-free structures; memory order |
| Parallel work | Splitting work; thread pools; what limits the gain (Amdahl's law); data parallelism | Vector instructions; graphics processors for computing |
| Finding the slow part | Profiling; benchmarks; latency and throughput; threads waiting for each other | Flame graphs |
| Working with the hardware | Caches; data laid out for the cache; fewer allocations; batches; WebAssembly | Threads sharing a cache line; asynchronous input and output |
| Showing that it's correct | Testing code with threads; stepping through every order; safety and progress | Model checking |

### 206 Databases

| Chapter | Key | Then |
|---|---|---|
| Tables | Why not a file; tables, rows and keys; relations; designing a schema; removing repeats (normalization) | Entity diagrams; when to repeat data on purpose |
| Asking questions | SQL: select, filter, sort, join, group; changing data; views | Window functions; relational algebra |
| Keeping it right | Constraints; transactions; two changes at once; locks on rows and tables; shared and exclusive locks; deadlock between transactions; migrations; SQL injection; backups | Isolation levels; checking for conflicts at the end (optimistic); recovery logs |
| Keeping it fast | Indexes; reading a query plan; caching | B-trees; join methods |
| Other kinds | Documents; key and value; when to use which | Graph, time series and vector databases; search |

### 306 Networks and Distributed Systems

| Chapter | Key | Then |
|---|---|---|
| How the internet works | Packets and layers; addresses and names (DNS); TCP and UDP; HTTP; encryption on the way (TLS) | Routing; wireless; congestion |
| Many computers | Client and server; remote calls; queues; load balancing; caching; copies of data; splitting data | Peer to peer; edge computing; streaming |
| When parts fail | Timeouts and retries; doing it twice safely; consistency; the CAP trade-off | Agreement (Raft); clocks and order; transactions across computers |
| Playing together | Turn-based and real-time; who decides; hiding delay; cheating | Rollback; predicting movement |

### 307 Data Analysis

Taught in a notebook, as noted in `CURRICULUM.md`, 3.0. Projects: balance a game's numbers, and analyze recordings of automatic play.

| Chapter | Key | Then |
|---|---|---|
| Getting data ready | Reading files: CSV and JSON; missing and wrong values; tables of data; joining and grouping; where data came from; golden data sets | Pipelines; very large data |
| Describing it | Average, median and spread; distributions; outliers; comparing groups | Time series; places on a map |
| Showing it | Choosing a chart; scales; honest charts; explaining a result | Interactive charts; perception |
| Drawing conclusions | Samples; uncertainty; testing an idea; correlation isn't cause; fitting a line | Experiments; many tests at once |
| Simulating | Chance from a seed; running it many times; changing one thing | Optimizing; Monte Carlo methods |

### 407 Machine Learning

| Chapter | Key | Then |
|---|---|---|
| Learning from examples | Features and labels; training and test data; regression; classification; overfitting; nearest neighbors; decision trees | Regularizing; combining models |
| Judging a model | Accuracy and its traps; false positives and negatives; bias in data; a simple baseline | Explaining a model; drift |
| Neural networks | Neurons and layers; gradient descent; training a small network | Images (convolution); sequences; transformers |
| Other ways to learn | Grouping without labels; learning from rewards | Recommendations; playing games |
| Language models | How they work, simply; what they get wrong; building with one: prompts, tools, tests | Searching your own documents; agents; tuning |

### 208 Game Development

The Academy uses Lasse Engine here, so every chapter is also something that the engine must support (`docs/engine/`).

| Chapter | Key | Then |
|---|---|---|
| The loop | The game loop; time between frames; input; drawing order; states of a game | Fixed time step; pausing; replays |
| Things in a scene | Nodes, parents and children; scripts; scenes; events and triggers; a camera | Components; reusing scenes; object pools |
| Moving and touching | Coordinates; speed; collision shapes; walls; areas; tile maps | Slopes; jumping that feels right; swept collisions |
| Look and sound | Sprite sheets and animation; easing and `lerp`; particles; music and effects; game screens | Shaders; adaptive music |
| Characters that act | State machines; following a path; simple choices; dialogue as data | Behavior trees; steering |
| Finishing a game | Rules and balance; levels; saving; playtesting; speed on slow computers | Making levels by program; translations; publishing |

### 308 Graphics and Simulation

| Chapter | Key | Then |
|---|---|---|
| Drawing | Pixels and color; lines and shapes; transparency; textures; how a graphics processor draws; shaders | Smooth edges; image filters |
| Moving with math | Vectors; matrices for moving, turning and scaling; curves and paths; blending animations | Moving a chain of joints |
| Physics | Forces; steps in time; bouncing; springs; many collisions at once | Rigid bodies; fluids |
| Worlds that grow | Noise; random maps; cellular automata; flocks | Growth rules; generating by constraints |

3D stays out, as in the engine.

### 309 Security

Taught as defense. Exercises only attack small programs that come with the lesson.

| Chapter | Key | Then |
|---|---|---|
| Thinking about security | What to protect, and from whom; least privilege; defense in layers; trust; mistakes people make | Risk; policies |
| Weak spots in software | Injection; cross-site scripting; forged requests; broken permissions; unsafe packages; leaked secrets | Memory errors in C; timing; race conditions |
| Cryptography, used well | Hashing; storing passwords; shared and public keys; signatures; certificates; why not to write your own | The math behind it; zero-knowledge proofs |
| Systems that hold | Sandboxes; the browser's rules; logins and tokens; updates; finding bugs with random input (fuzzing); what to do after a break-in | Hardware security; forensics |

### 210 Math for Programmers

A topic is taught inside the class that first needs it. This class collects them for those who want the whole.

| Chapter | Key | Then |
|---|---|---|
| Logic and sets | Truth tables; simplifying conditions; sets; relations; functions in math and in code | Predicate logic |
| Numbers | Remainders; rounding; number bases; primes; logarithms | Modular arithmetic for cryptography |
| Proof and counting | Proof by example and by contradiction; induction; permutations and combinations; graphs | Recurrences |
| Chance | Probability; expected value; conditional probability; distributions | Bayes' rule; Markov chains |
| Space | Coordinates; distance; angles; vectors; matrices | Rates of change (calculus), for 407 |

## Ideas that run through every class

These get no class of their own. Each class teaches its part, so nobody can miss them by skipping one.

| Idea | Where it is strongest |
|---|---|
| Specs and test cases | Every lesson; deepest in 201 and 301 |
| Organizing problems into the right spaces, and testing from the outside | Only testing from the outside in 101; choosing the outside of a small program in 201; in depth in 301 |
| Reading code by others | 101 chapter 5, 203, 301 |
| Security | 204, 206, 303; whole in 309 |
| Speed | 202, 208; whole in 405 |
| Accessibility | 204, 208; whole in 304 |
| Privacy, fairness, law and licenses, and effects on people | 203, 204, 307, 407 |
| Explaining your work in writing | 203, 301, 307 |
| Working with AI | 203 and 407 only |
| History: why it is this way | One paragraph in a lesson, where it helps |

## How the big concepts grow

The owner's rule (2026-12-31, `CURRICULUM.md`, section 1): the deeper the concept, the earlier and simpler its first mention. The first mentions are planned; when writing or
revising a lesson, check that its own is there. Early ones say "we'll discuss this in more detail later", advanced ones "as you recall from ...".

| Concept | First mention, in 101 | Grows in | In depth |
|---|---|---|---|
| **Separating problems** | A function does one job (Inputs and results); an object hides its inside; Testing from the outside | 201, 203 (small changes) | 301, then 401 |
| Specs and testing | Every lesson; Writing test cases | 201, 203 | 301, 405 for threads |
| Concurrency | A program runs one line at a time, in order (Loops); a game keeps running while it waits for a key (Snake) | 204 (waiting), 206 (two changes at once) | 305, 405 |
| Shared data and memory | Making a copy | 201 (references), 205 (pointers) | 305, 311 (ownership) |
| Promises that get checked | `const`; types; read-only data | 201 (invariants, generics) | 311 (type checkers) |
| Speed and cost | How much space a type takes (Types); a loop does its work once per value (Loops) | 201 (copying), 202 | 302, 405 |
| When things fail | Mistakes and errors; `null` | 201 (throwing), 204 | 303, 306 |
| Not trusting input | Checking what the player typed (Guess the number) | 204, 206 | 304 |
| How code becomes a running program | The red line means that it won't compile (Mistakes and errors) | 205, 211 | 311 |
| Working with others | Names that others understand (Values and variables); unfamiliar code | 203 | 301, 303 |
| Chance and uncertainty | The computer's random choice (Rock, paper, scissors) | 210, 208 | 307, 407 |
| Designing for people | Clear messages to the player (the games) | 204, 208 | 304 |

## What we compared with

| Source | What it gave | May we adapt its text? |
|---|---|---|
| MIT's course catalog (course 6), and [6.102](https://web.mit.edu/6.102/www/sp25/)'s 19 readings | The classes, and the topics of 201 | 6.102: yes, CC BY-SA with credit |
| [MIT OpenCourseWare](https://ocw.mit.edu/) | Free course material for many of our 300 and 400 classes | No, non-commercial: link only |
| [MIT's Missing Semester, 2026](https://missing.csail.mit.edu/) | 203 and 303; it now also covers coding with AI agents | No, non-commercial: link only |
| [CS2023](https://csed.acm.org/knowledge-areas/), the recommendations of ACM, IEEE and AAAI for a computer science degree | The check that nothing large is missing (below) | Used as a checklist only |
| [Berkeley's courses](https://www2.eecs.berkeley.edu/Courses/CS/) and [CS 61B](https://sp25.datastructur.es/) | The second opinion on classes; the order of 202 | Checklist only |
| Harvard's [CS50](https://cs50.harvard.edu/x/) and [CS50 Web](https://cs50.harvard.edu/web/) | The order for beginners; 204 | Checklist only |
| [OSSU](https://github.com/ossu/computer-science) and [Teach Yourself CS](https://teachyourselfcs.com/) | What people who teach themselves are told to study | Checklist only |
| [SWEBOK 4](https://www.computer.org/education/bodies-of-knowledge/software-engineering), the IEEE's guide to software engineering | 301 and 303 | Checklist only |
| [The Odin Project](https://www.theodinproject.com/paths/full-stack-javascript) and [roadmap.sh](https://roadmap.sh/roadmaps) | What jobs ask for, mostly 204 and 303 | Checklist only |
| [Game Programming Patterns](https://gameprogrammingpatterns.com/contents.html) | 208: loop, state, component, object pool | Code yes (MIT), text no |

These were read as outlines, catalogs and topic lists, not followed as courses. SWEBOK's own page couldn't be opened, so that one is from its list of
18 areas. Stanford's and Carnegie Mellon's pages couldn't be opened, so they aren't included.

**Check against the 17 areas of CS2023:**

| Area | Our classes | Area | Our classes |
|---|---|---|---|
| Algorithmic foundations | 202, 302, 402 | Networking | 306 |
| Architecture and organization | 205 | Operating systems | 305 |
| Artificial intelligence | 407, search in 302 | Parallel and distributed computing | 405, 306 |
| Data management | 206, 307 | Software development fundamentals | 101, 201 |
| Programming languages | 201, 311 | Software engineering | 203, 301, 303 |
| Graphics | 208, 308 | Security | 309 |
| Human-computer interaction | 304 | Society, ethics and the profession | Through every class |
| Math and statistics | 210, 307 | Systems fundamentals | 205, 305, 306 |
| | | Specialized platforms | 204, 208 |

**Left out on purpose:** electronics and chip design, robotics, embedded devices, phone apps, 3D and virtual reality, computer vision and speech beyond a
mention, quantum computing beyond a mention, blockchains, and courses on one product or framework.

## What our plan was missing

1. **Topics that lost their place.** The older plan had sixteen topics in 1.5 to 1.8. When 101 got its six chapters, only one of them came along: many
   objects of one kind (`B4`). One more is now back in 101 (`D6`), and the other fourteen are in 201 and 205 above.
2. **Tic-tac-toe needs one of them.** Chapter 6 of 101 has tic-tac-toe, and placing a mark without changing the old board needs copying (`D6`), so it
   comes first now. Good names and breaking a problem down (`B1`, `B2`) would help there too, but stay in 201.
3. **New compared with our notes:** requirements, designing for people, operating systems, databases and networks as real subjects, languages and compilers,
   statistics, theory, and running software after its release.
4. **The front page promises** large systems, several repositories and teams. That is 203, 301 and 303 together.

## What to build first

The owner's aim (2026-12-31): **the minimum needed to start Game Development.** The matrix page marks these classes; all others are planned, without an order or a date.

| Order | Class | Status | What the path needs from it |
|---|---|---|---|
| 1 | **101** Software Development Fundamentals | Open now | Chapters 1 to 3 are written, and part of them is still a draft; 4 to 6 are still to write. Chapter 4 (interfaces and objects) matters most here |
| 2 | **201** Object-Oriented Design | Up next | Choosing objects, hiding their insides, testing from the outside |
| 3 | **208** Game Programming | Up next | Runs next to the engine: each engine step gives a chapter, and each chapter tests the engine |

218 Game Design only needs 101, but 208 can start without it. 103, 202 and 212 help later (308 and 318), and aren't needed to start.

## Decided by the owner, 2026-12-31

1. **AI as a topic:** none in 101 and 201. 203 covers reviewing code written by AI, and 407 covers building with language models.
2. **Copying before tic-tac-toe:** 101 gets one practical lesson, Making a copy (`D6`), at the start of chapter 6: `=` doesn't make a new array, `[...board]` does.
   References (`M3`) and pass by value or reference are for 201, and pointers for 205.
3. **Data analysis and machine learning** are two classes, 307 and 407.
4. **Java** is a class of its own, 211.
5. **No class about programming languages as such.** 311 teaches parsers, transpilers and compilers, and compares languages on the way. It replaces 401.

6. **Operating systems and concurrency** are two classes: 305 Operating Systems introduces threads and the mutex, and 405 Advanced Systems and Concurrency goes deep.
   No class is called Performance: speed belongs to 405. Lock (databases, 206) and mutex (software, 305) are both taught by name.

The key topics of each class are still proposed. The owner approves them per class, before its first lesson is written.
