# DISCOVERY.md — Phase 1: Business Understanding & Requirement Discovery

| Item | Value |
|---|---|
| Project | AI-powered Sales Intelligence & Presentation Automation Platform for W&H |
| Phase | 1 — Business Understanding & Requirement Discovery |
| Status | **Approved (2026-11-25)**. Living document: updated as W&H answers arrive |
| Last updated | 2026-11-25 |
| Research basis | Public information only (W&H official website `wh.group`, plus trade press where noted). **No W&H stakeholder has been consulted yet.** |

## How to read this document

Every statement is tagged with one of these labels:

| Label | Meaning |
|---|---|
| **[VERIFIED]** | Stated on W&H's official website (URL given). It is a public claim by W&H, not an independent fact. |
| **[PRESS]** | Reported by third-party trade press. Usually repeats vendor claims. |
| **[HYPOTHESIS]** | Our reasoning about how things *might* work. It must be confirmed with W&H before it becomes a requirement. |
| **[OPEN]** | Unknown. Needs a stakeholder answer. |

> Rule: nothing tagged HYPOTHESIS or OPEN may appear in REQUIREMENTS.md or PRD.md until W&H confirms it.

---

# A. Verified information about W&H

All website facts were retrieved on 2026-11-25 from `https://www.wh.group/int/en/…` unless stated otherwise.

## A1. Company profile

| Fact | Value (as published) | Source | Tag |
|---|---|---|---|
| Legal name / brand | Windmöller & Hölscher (W&H); trade-fair listing shows "Windmöller & Hölscher SE & Co. KG" | [W&H Group](https://www.wh.group/int/en/company/w_h_group/), [FachPack](https://www.fachpack.de/en/exhibitors/windmoeller-hoelscher-se-co-kg-2444682) | VERIFIED / PRESS |
| Headquarters | Münsterstraße 50, 49525 Lengerich, Germany | W&H Group page | VERIFIED |
| Founded | 1869 (by Hermann Hölscher and Gottfried Windmöller) | [History](https://www.wh.group/int/en/company/w_h_group/150_years_building_the_future_together/) | VERIFIED |
| Ownership | Described as "a family-owned business" (Financial Solutions page). The History page says nothing about ownership. | [Financial Solutions](https://www.wh.group/int/en/services/financial_solutions/) | VERIFIED (one source only) |
| Revenue | "In 2025 … reached sales of over 1 billion EUR" | W&H Group page | VERIFIED |
| Employees | "Approximately 3,400" (Group page) vs "more than 3,221" (Regional Offices page). **The two pages conflict and neither is dated.** | W&H Group; [Regional Offices](https://www.wh.group/int/en/company/w_h_group/regional_offices/regional_offices.html) | VERIFIED (inconsistent) |
| Customers | "More than 5,000 customers" | W&H Group page | VERIFIED |
| Global reach | Machines "in use in over 130 countries" (Group page) vs "over 100 countries" (Regional Offices). **The two pages conflict.** | as above | VERIFIED (inconsistent) |
| Sales regions | Asia, Europe, Latin America, Middle East Africa, North America; country sites for Germany, Austria/CEE, USA/Canada, Greater China | Regional Offices; homepage | VERIFIED |
| Executive board | Dr. Falco Paepenmüller (CEO/CTO), Dr. Sascha Witt (CSO), Dr. Philipp Ecken (CFO) | W&H Group page | VERIFIED |
| Group companies | **GARANT**: paper bags, carrier bags, large sacks; new and second-hand machines. **AVENTUS**: joint venture with HAVER & BOECKER (2018) for filling and palletising of free-flowing bulk goods. **W&H Machinery** (formerly BSW Machinery, integrated 2017). Production site in Prostějov, Czech Republic. | W&H Group page; History; [FFS page](https://www.wh.group/int/en/our_products/converting/form_fill_and_seal_(ffs)/) | VERIFIED |

**Why this matters for us:** a Chief Sales Officer sits on the executive board, and the company sells across five world regions. That points to a large, international sales organisation, possibly with different regional practices. [HYPOTHESIS]

## A2. Product portfolio

W&H builds machines for **making, printing and converting flexible packaging**: film, paper, laminates and woven or non-woven materials.

### Extrusion: making the film
| Line | Named machines | What it is (as published) | Tag |
|---|---|---|---|
| Blown film | **VAREX II** ("customized high-output blown film line for demanding applications", up to 11 layers); **OPTIMEX II** (3- and 5-layer polyolefin film); **OPTIMEX II FFS** (heavy-duty sack film); **AQUAREX** (water-cooled; medical films and up to 11-layer barrier films) | Blown film lines since 1967 | VERIFIED |
| Cast film | **FILMEX II** Stretch, CPP/CPE, Barrier, Custom; **Die Control Wizard** ("fully automatic die control") | — | VERIFIED |
| Other extrusion | Machine-direction orientation (MDO) units, winders (FILMATIC II), automation and assistance systems (EASY2 Change, Turbostart), retrofits | Named on site | VERIFIED |

### Printing
| Line | Named machines | Tag |
|---|---|---|
| Central-impression (CI) flexo presses | **ALPHAFLEX, ONEFLEX / ONEFLEX Ultimate, MIRAFLEX II** ("best-selling flexo press worldwide", a W&H claim), **NOVOFLEX II, VISTAFLEX II** | VERIFIED |
| Rotogravure presses | **HELIOSTAR II A** ("most cost efficient"), **HELIOSTAR II S** ("most advanced") | VERIFIED |
| Stack-type flexo presses | **FLEXA II** (paper sacks), **FLEXA 600** (inline in converting machines), **LINAFLEX by GARANT** (bag inline printer), **SERVOTEX** (woven fabric; a link title suggests this business was sold to Starlinger, not verified) | VERIFIED |
| Inspection & automation | **VISION** family (web inspection), **EASY** modules (register, impression, colour matching), **TURBOCLEAN** (inking and wash-up), sleeve and roll handling automation | VERIFIED |

### Converting: turning film or paper into sacks and bags
| Line | Named machines | Tag |
|---|---|---|
| Tubers | **AM 8715 CL** (cement and building-material sacks), **AM 8715, AM 8715 DP, AM 8725, AM 8735**, **POLYTEX** (PE film sacks), **ROTALINER** (liner sacks), FLYMATIC unwinders | VERIFIED |
| Bottomers | **AD 8320 CL, AD 8320, AD 8360, AD X** (modular), **AD 8930, AD 8970, AD PLASTIC 2** (PE valve sacks) | VERIFIED |
| Form, Fill & Seal | FFS by AVENTUS; ARCOMAT palletiser | VERIFIED |
| Small and carrier bags | GARANT machines (e.g. AM 2160, AD 2372 offered second-hand) | VERIFIED |

### Services & digital
| Offering | Published details | Tag |
|---|---|---|
| **RUBY** (IoT / production data platform) | Every new machine includes "RUBY Essentials". Add-ons: RUBY Go, Check, Anilox, Track, and Connect 4 Flow (two-way job-data exchange with ERP/MES). Data sampling "up to every second"; visualisation up to 30 days; OPC UA interface; works with extrusion machines from 2015 and printing machines from 2016 onwards. | [RUBY](https://www.wh.group/int/en/services/w_h_services/digital_services/ruby.html) — VERIFIED |
| Remote services (IDC, since 1994) | "Free 24/7 service hotline"; "more than 40 experts"; "over 85 percent of all reported problems are successfully resolved remotely" | [Remote Services](https://www.wh.group/int/en/services/w_h_services/remote_services/) — VERIFIED |
| Lifecycle services | Service Plan, Inspection Plan (yearly visits), Remote Package. Benefits described only in words ("reduction of unplanned machine downtime"). | [Lifecycle](https://www.wh.group/int/en/services/w_h_services/lifecycle_services/lifecycle_services/) — VERIFIED |
| Upgrades & retrofits | Modernisation of older W&H machines; new modules added to installed machines | [Upgrades & Retrofits](https://www.wh.group/int/en/services/w_h_services/upgrades_retrofits/) — VERIFIED |
| Parts | Parts shop and parts identification; a new spare-parts centre in Lengerich has been announced (news, 20.11.2026) | homepage / news — VERIFIED |
| W&H Academy | Customer training (online, on-site), consulting, technology events | Academy — VERIFIED |
| Technology Center | "10.000 sqm", described by W&H as "largest technology center in the market". Used for demonstrations and trials, application testing, training, in-house expos. | [Technology Center](https://www.wh.group/int/en/company/research_development/technology_center/) — VERIFIED |
| Financial Solutions | Export-finance team; "more than 50 international financial institutions"; covered payment terms, supplier's loan backed by an export credit agency (ECA), leasing, ECA buyer's loan for projects "of EUR 5 million or above" | [Financial Solutions](https://www.wh.group/int/en/services/financial_solutions/) — VERIFIED |
| Quick Ship | Pre-configured machines (from demo or training facilities) with faster delivery | [Smart Deals](https://www.wh.group/int/en/our_products/smart_deals/) — VERIFIED |

## A3. Customer types and markets (as published)
- Converters of "all food and non-food flexible packaging" (VISTAFLEX II, HELIOSTAR II S pages). [VERIFIED]
- Film producers: barrier, MDO, stretch, CPP/CPE, wide film, and clean-room film for **pharma and microelectronics**. [VERIFIED]
- Makers of **heavy-duty sacks, paper sacks and valve sacks** for cement, building materials and bulk goods. [VERIFIED]
- Paper bag and carrier bag makers (GARANT). [VERIFIED]
- Bulk-goods fillers in "chemicals, food and animal feed" (AVENTUS FFS). [VERIFIED]
- Example customers shown publicly ("Masters of Packaging"): Rani Plast (Finland), TPN FlexPak (Thailand), CNG (USA), Lenzing Plastics (Austria). A customer quote: "We use nine VISTAFLEX presses at APC". [VERIFIED]

## A4. Published performance figures (examples, quoted exactly)

> These are **W&H marketing or specification figures**. They show the *kinds* of metrics W&H talks about publicly. They are **not** data for our platform. Real figures will come from W&H's Excel files.

| Machine / system | Metric | Published value | Tag |
|---|---|---|---|
| VISTAFLEX II L | Colour decks / print width / max repeat / speed | 8 or 10 / 1,300–1,650 mm / 1,250 mm / 600 or 800 m/min | VERIFIED |
| VISTAFLEX II X | Colour decks / print width / speed | 8 / 2,000–2,200 mm / 600 or 800 m/min | VERIFIED |
| VISTAFLEX II | Pre-make-ready | "up to four subsequent jobs while press is running" | VERIFIED |
| HELIOSTAR II S | Decks / width / repeat / speed | max. 14 / 800–1,600 mm / 450–920 mm / 500 or 600 m/min | VERIFIED |
| HELIOSTAR II A | Decks / width / repeat / speed | max. 14 / 800–1,300 mm / 450–920 mm / 400 or 500 m/min | VERIFIED |
| ALPHAFLEX (Quick Ship unit) | Print units / width / speed | 8 / 1,270 mm / 500 or 400 m/min | VERIFIED |
| VAREX II | Line width / layers / screw size / die diameter | 1,300–3,600 mm / 1–11 / 50–135 mm / 160–900 mm. **Output in kg/h is not published** ("technical specifications are unique to your machine"). | VERIFIED |
| AD PLASTIC 2 | Mechanical speed | "max. 120 sacks/min" (footnote: actual speed depends on film recipe and sack construction) | VERIFIED |
| ARCOMAT 5 | Speed | "40 cycles/min" | VERIFIED |
| EASY2 Change / Turbostart | Time and resource saving | "50 %"; Turbostart reduces ">500 manual parameter changes to a seven-step process" | [Reduce Material & Waste](https://www.wh.group/int/en/sustainability/produce_sustainably/reduce_material_waste/) — VERIFIED (vendor claim) |
| Die Control Wizard | Waste and time saving | "up to 70 %" | VERIFIED (vendor claim) |
| Customer retrofit (CNP, Tunisia) | Job change, waste, output | Job change about 3 min; waste down to about 20 kg; 610 kg/h, >20 % output increase | [PRESS](https://packagingsouthasia.com/packaging-production/unique-retrofit-solutions-from-w-h) (vendor-sourced) |
| Customer case (Dalian Jutong, China) | Changeover time | "reduced by approximately 40 %" with EASY2 Change | W&H e-magazine — VERIFIED (vendor case study) |

**Observations** [HYPOTHESIS]:
1. Many machines are **configured to order**, so specifications vary by machine ("unique to your machine"). The comparison data reps use is therefore probably **project-specific**, not a fixed catalogue.
2. W&H publicly sells on **speed, width, number of colours or layers, changeover time, waste and material savings, automation and uptime**. It rarely publishes energy, OEE or TCO numbers. Those may exist internally or not at all.
3. Most figures come with qualifiers ("up to", "max.", "mechanical speed", "depends on…"). **Our platform must keep these qualifiers.** Showing "120 sacks/min" without "mechanical, max." would misstate the claim.

## A5. Sustainability positioning [VERIFIED]
- "GREENOVATION" programme since 2009. Pillars: Produce Sustainably, Circular Economy, Environment/Governance/Social.
- Recyclable packaging solutions "optimized for mechanical recycling": All-PE, MDO-PE, MDO-PP, PE with EVOH, PE film with PA recyclate, high-performance paper packaging.
- Hosts ISO/TC 270/WG 2 standardisation meetings (news, 20.11.2026).
- No energy-use (kWh) or CO₂ figures are published on the pages we read.

## A6. Not verified / gaps in public information
- Formal ownership structure (beyond one "family-owned" statement).
- Current employee and country counts (two pages conflict).
- Output (kg/h), changeover minutes, energy, OEE and TCO figures for most machines.
- Any published ROI or TCO calculator: **none found.**
- How W&H sales teams are organised internally (by product division, by region, or both).
- Linked pages we did not read: Production & Quality, Packaging 4.0, Greenovation sub-pages, Retrofit detail pages, Automation & Assistance detail pages.

---

# B. Possible sales workflows and business scenarios

> **Everything in Section B is HYPOTHESIS.** It is based on how capital-equipment sales generally work and on what W&H publishes. It is meant to guide stakeholder interviews, **not** to serve as requirements.

## B1. What the sales process might look like

W&H sells high-value, configured-to-order capital equipment, often financed (ECA buyer's loans start at EUR 5 million). That usually means a long, consultative, multi-stakeholder sale. A possible sequence:

```
1. Lead / trigger        → trade fair (K, interpack, …), existing-customer contact,
                           service/RUBY insight, retrofit need, tender, capacity expansion
2. Needs analysis        → customer's products, materials, volumes, quality targets,
                           current machines, plant constraints, sustainability goals
3. Technical concept     → product specialist / application engineer defines configuration
4. Trials (optional)     → test runs at the Technology Center with customer material
5. Business case         → output, waste, changeover, staffing, energy → value / payback
6. Quotation             → configuration + price + options + service + financing
7. Negotiation           → comparisons vs. alternatives / competitors / do-nothing
8. Decision committee    → owner/CEO, CFO, plant/production manager, technical lead
9. Order, delivery, installation, after-sales (service, parts, retrofits, RUBY)
```
Open questions: which steps actually exist, who owns each one, and **at which step the Excel files and presentations are used.** [OPEN]

## B2. Who might be in the room (customer side) and what they care about

| Customer role | Likely concerns | Kind of slide content that might persuade them |
|---|---|---|
| Owner / CEO | Growth, market position, risk | Capacity gain, new market or application, strategic fit |
| CFO / Finance | Investment, payback, financing | Payback period, total cost of ownership (TCO), cash flow, financing options |
| Plant / production manager | Output, uptime, staffing, waste | Output per shift, changeover time, waste, operators needed |
| Technical / process engineer | Specs, materials, quality | Widths, layers, colours, tolerances, material compatibility |
| Sustainability / quality lead | Recyclability, material reduction, certifications | Down-gauging, mono-material capability, waste and energy reduction |
| Purchasing | Price, terms, alternatives | Side-by-side options, inclusions, service terms |

## B3. Scenarios where Excel data might be presented

| # | Scenario | Possible comparison | Tag |
|---|---|---|---|
| S1 | **New investment** (new plant or new application) | W&H machine configuration A vs B vs C | HYPOTHESIS |
| S2 | **Replacement** of an old machine (W&H or competitor) | Existing machine vs new W&H machine | HYPOTHESIS |
| S3 | **Retrofit vs new machine** | Upgrade existing W&H machine vs buy new | HYPOTHESIS |
| S4 | **Competitive deal** | W&H vs competitor offer (legally sensitive) | HYPOTHESIS |
| S5 | **Technology choice** | e.g. flexo vs rotogravure, blown vs cast film, with vs without automation modules | HYPOTHESIS |
| S6 | **Option upsell** | Base machine vs base + EASY / TURBOCLEAN / VISION / RUBY modules | HYPOTHESIS |
| S7 | **Service / lifecycle offer** | With vs without Service Plan / Remote Package | HYPOTHESIS |
| S8 | **Sustainability case** | Material savings from down-gauging, recyclable mono-material structures | HYPOTHESIS |
| S9 | **Financing proposal** | Cash purchase vs leasing vs ECA-backed loan | HYPOTHESIS |
| S10 | **Internal use** | Sales manager reviews, pipeline/forecast decks, product-management comparisons | HYPOTHESIS |

## B4. Kinds of machine-to-machine comparisons that could matter [HYPOTHESIS]
1. **Same family, different configuration**: VISTAFLEX II L vs X; 8 vs 10 colour decks; 600 vs 800 m/min.
2. **Different model tiers**: HELIOSTAR II A ("cost efficient") vs II S ("most advanced"); ALPHAFLEX vs MIRAFLEX II vs VISTAFLEX II.
3. **Different technologies for the same packaging result**: flexo vs gravure; blown vs cast film.
4. **Old vs new**: the customer's installed machine vs a current-generation machine.
5. **Retrofit vs replacement.**
6. **W&H vs competitor**: needs legal and marketing rules.
7. **Scenario comparison on one machine**: different job mixes, run lengths, materials or shift models.

## B5. Performance metrics that could matter [HYPOTHESIS: to be confirmed against real Excel files]

| Category | Example metrics | Notes |
|---|---|---|
| Throughput | Output (kg/h, m/min, sacks/min, bags/min), net vs mechanical speed | Must keep qualifiers such as "max." and "mechanical" |
| Format / capability | Print or working width, repeat, colour decks, layers, die diameter, sack width range | Mostly published specs |
| Changeover / setup | Changeover time (min), make-ready time, jobs per shift, start-up time | Major value driver for short-run printing |
| Waste | Start-up waste (kg or m), changeover waste, scrap rate (%) | W&H publishes % claims |
| Availability | Uptime, unplanned downtime, OEE (availability × performance × quality) | OEE not published by W&H |
| Quality | Register accuracy, thickness tolerance, defect detection | Possibly qualitative |
| Material | Down-gauging (µm), raw-material consumption, recyclate share | Linked to sustainability |
| Energy | kWh per kg or per 1,000 m², drying energy | Not published |
| Labour | Operators per shift, skill level, automation degree | — |
| Footprint | Floor space, utilities | — |
| Lifecycle | Service costs, spare parts, expected lifetime, upgradeability | — |

## B6. Information that could show commercial value [HYPOTHESIS]
- **Productivity gain**: extra annual output from higher speed or shorter changeovers. Example of the logic only: (time saved per changeover) × (changeovers per year) × (output per hour).
- **Waste savings**: material saved per year × material price.
- **Labour savings**: fewer operators or less manual intervention.
- **Energy savings**: where W&H has measured data.
- **Revenue opportunity**: new products or markets the machine enables (e.g. barrier or recyclable films).
- **Payback / ROI / TCO**: investment vs annual savings or extra margin over the machine's life.
- **Risk reduction**: uptime from remote service (W&H publishes "over 85 % resolved remotely"), lifecycle plans.
- **Financing impact**: monthly cost under leasing or ECA loans vs cash.
- **Sustainability value**: material reduction, recyclability, which affects customer compliance and brand-owner demands.

> ⚠️ Every one of these calculations needs **inputs from the customer** (their prices, volumes, shifts, wages) and **approved formulas from W&H**. **We must not invent formulas or default values.** Which formulas are approved, and who owns them, is a key question.

## B7. Early implications for the platform (for later phases, not decisions yet)
- Figures are configuration-specific and full of qualifiers, so **cell-level traceability** and keeping footnotes are important.
- Data may include **customer-confidential inputs and W&H pricing**, so access control and confidentiality matter from day one.
- A multi-region, multi-language sales force may need **English and German output** and locale-aware number formats.
- Competitor comparisons may need **legal or marketing guardrails**.
- RUBY production data could become a future data source (e.g. a customer's actual performance on their current W&H machine). This is a suggestion only, not in scope.

---

# C. Questions for W&H stakeholders

Grouped by topic. ★ = high priority.

## C1. Current process
1. ★ Walk us through a recent real deal from first contact to order. Where did Excel come in, and where did slides come in?
2. ★ Who creates the comparison Excel files: sales reps, product managers, application engineers or a central team?
3. Who creates the customer presentations today, and how long does one take?
4. Do reps present slides, the Excel file itself, or a printed or PDF quotation?
5. ★ Who reviews or approves a deck or figures before the customer sees it?
6. What goes wrong today: errors, outdated numbers, inconsistent branding, time, weak storytelling?
7. Does the process differ by division (extrusion, printing, converting), region or group company (GARANT, AVENTUS)?

## C2. The Excel data
8. ★ Can we get 3–5 **real or anonymised** sample files covering different divisions and scenarios?
9. Is there a standard template, or does each team or person build their own?
10. Which features do the files use: formulas, macros, multiple sheets, links to other workbooks, pivots, charts, merged cells, hidden sheets?
11. Where do the numbers come from: specs, test runs at the Technology Center, RUBY data, customer input, competitor brochures, ERP/CRM?
12. How are versions managed? Is there a "master" source for machine specs?
13. Languages, units (metric/imperial), currencies and number formats in use?

## C3. Comparisons, metrics and calculations
14. ★ Which comparisons are most common (see B4)? Which bring the most value?
15. ★ Which metrics matter most to customers in each division?
16. ★ Do reps calculate ROI, payback, TCO or savings today? **Are the formulas approved, documented and owned by someone?**
17. Should the platform only **present** numbers from the files, or also **calculate** new ones?
18. Are competitor comparisons allowed? Under which legal or marketing rules?
19. How must qualifiers ("max.", "mechanical speed", "depends on…") and disclaimers be shown?

## C4. Presentations
20. ★ Is there an official W&H PowerPoint template and corporate-design guide? Can we get example decks (good and bad)?
21. Is there a standard storyline or slide order? Typical length?
22. Must charts be editable native PowerPoint charts?
23. Are there mandatory slides (company intro, disclaimers, legal notes) or approved marketing text?
24. Which output languages are needed?

## C5. Users, security and compliance
25. ★ Who would use the platform first, and how many users in which regions?
26. How sensitive is the data (prices, margins, customer data, competitor intelligence)? Who may see what?
27. ★ What are W&H IT's rules on **cloud AI services** and data residency (EU)? Is any provider already approved (e.g. Microsoft Azure / Microsoft 365)?
28. Is single sign-on via Microsoft Entra ID (Azure AD) expected?
29. Is an audit trail required (who generated which deck, from which data, when)?

## C6. Systems and integration
30. Which CRM, ERP and document systems are in use (e.g. Salesforce, SAP, SharePoint)? Is integration needed now or later?
31. Preferred hosting (W&H cloud tenant vs on-premises) and any mandated tech stack?

## C7. Scope and success
32. ★ What must this POC prove, to whom, and by when?
33. How will success be measured: time per deck, error rate, adoption, win rate?
34. Who is the product owner and final decision-maker on our side of W&H?
35. Budget limits for infrastructure and AI usage?

---

# D. Stakeholders to consult

| Stakeholder | Why we need them | What to ask / collect |
|---|---|---|
| **Sales representatives / area sales managers** (several regions and divisions) | Primary users; know the real workflow and pain points | Walk-through of a real deal, sample files and decks, pain points |
| **Sales management / CSO office** | Sponsor; defines goals, standards and success metrics | POC objectives, KPIs, priority divisions and regions |
| **Product management** (extrusion, printing, converting) | Owners of machine specs and positioning | Master spec sources, approved claims, comparison logic |
| **Application / process engineers & Technology Center** | Source of trial and performance data | How test data is captured, its reliability and qualifiers |
| **Sales engineering / proposal / quotation team** | May build the Excel business cases | Templates, formulas, configuration-to-price process |
| **Controlling / Finance (incl. Trade Finance team)** | Owners of ROI, TCO and financing logic | Approved formulas, financing scenarios, rules on showing prices |
| **Marketing / Corporate Communications** | Brand, templates, approved messaging | PPT master template, CI guide, approved text, image library |
| **Legal / Compliance** | Competitor claims, disclaimers, data protection (GDPR) | Rules for comparisons, mandatory disclaimers, data classification |
| **IT / Information Security / Enterprise Architecture** | Hosting, SSO, AI usage policy, integrations | Approved cloud and AI services, security requirements, CRM/ERP landscape |
| **Service / Digital (RUBY, Lifecycle)** | Possible future data source and offer content | Whether service or RUBY data feeds sales cases |
| **Group companies (GARANT, AVENTUS)** (optional) | May have different processes | Whether they are in scope |
| **Key users / champions** (1–3 experienced reps) | Ongoing feedback and acceptance testing | Weekly reviews during the POC |

---

# E. Top 10 questions to ask W&H first

1. **Can you show us a recent real deal from start to finish, including where the Excel files and presentations were used?**
2. **Can we get 3–5 real or anonymised Excel files and the presentations made from them?**
3. **Who creates these Excel files, and is there a standard template, or does every team build its own?**
4. **Which comparisons and metrics matter most to your customers in each division (extrusion, printing, converting)?**
5. **Do reps calculate ROI, payback, TCO or savings? If so, who owns and approves the formulas?**
6. **Should the platform only present numbers already in the Excel files, or is it allowed to calculate new figures?**
7. **Who reviews or approves figures and decks before a customer sees them, and what errors happen today?**
8. **Is there an official W&H PowerPoint template and brand guide, and are there mandatory slides or disclaimers (especially for competitor comparisons)?**
9. **What are W&H IT's rules for cloud AI services, data residency and confidential data (prices, customer data)?**
10. **What exactly must this POC prove, to whom, by when, and how will success be measured?**

---

## Sources
- W&H official site (retrieved 2026-11-25): [Group](https://www.wh.group/int/en/company/w_h_group/) · [History](https://www.wh.group/int/en/company/w_h_group/150_years_building_the_future_together/) · [Regional Offices](https://www.wh.group/int/en/company/w_h_group/regional_offices/regional_offices.html) · [Blown Film](https://www.wh.group/int/en/our_products/extrusion/blown_film_lines/) · [VAREX II](https://www.wh.group/int/en/our_products/extrusion/blown_film_lines/varex_ii/) · [Cast Film](https://www.wh.group/int/en/our_products/extrusion/cast_film_lines/) · [CI Flexo](https://www.wh.group/int/en/our_products/printing/ci_flexo_presses/) · [VISTAFLEX II](https://www.wh.group/int/en/our_products/printing/ci_flexo_presses/vistaflex_ii/) · [Rotogravure](https://www.wh.group/int/en/our_products/printing/rotogravure_presses/) · [HELIOSTAR II S](https://www.wh.group/int/en/our_products/printing/rotogravure_presses/heliostar_ii_s/) · [Stack-type Flexo](https://www.wh.group/int/en/our_products/printing/stack_type_flexo_presses/) · [Inspection & Automation](https://www.wh.group/int/en/our_products/printing/inspection_automation_systems/) · [Tuber](https://www.wh.group/int/en/our_products/converting/tuber/) · [Bottomer](https://www.wh.group/int/en/our_products/converting/bottomer/) · [FFS](https://www.wh.group/int/en/our_products/converting/form_fill_and_seal_(ffs)/) · [Smart Deals / Quick Ship](https://www.wh.group/int/en/our_products/smart_deals/) · [RUBY](https://www.wh.group/int/en/services/w_h_services/digital_services/ruby.html) · [Remote Services](https://www.wh.group/int/en/services/w_h_services/remote_services/) · [Lifecycle](https://www.wh.group/int/en/services/w_h_services/lifecycle_services/lifecycle_services/) · [Upgrades & Retrofits](https://www.wh.group/int/en/services/w_h_services/upgrades_retrofits/) · [Financial Solutions](https://www.wh.group/int/en/services/financial_solutions/) · [Technology Center](https://www.wh.group/int/en/company/research_development/technology_center/) · [Recyclable Solutions](https://www.wh.group/int/en/sustainability/circular_economy/recyclable_solutions/) · [Reduce Material & Waste](https://www.wh.group/int/en/sustainability/produce_sustainably/reduce_material_waste/)
- Trade press: [Packaging South Asia: W&H retrofit (CNP)](https://packagingsouthasia.com/packaging-production/unique-retrofit-solutions-from-w-h) · [Plastics Machinery Magazine: new W&H systems save time and cut waste](https://www.plasticsmachinerymagazine.com/extrusion/film/article/21115957/new-wh-systems-save-time-and-cut-waste) · [FachPack exhibitor listing](https://www.fachpack.de/en/exhibitors/windmoeller-hoelscher-se-co-kg-2444682)

---

## Change log
| Date | Change |
|---|---|
| 2026-11-25 | Initial Phase 1 draft from public research. No stakeholder input yet. |
