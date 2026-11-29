# Bowling Score Sheet

A live scoring aid for bowling. A Player's Balls are entered as they are bowled, and Totals are calculated. Five-pin is the original variant; ten-pin is the other option.

## Language

**Score Sheet**:
One outing: a date, one **Player** and one or more **Games**, all under a single **Variant**. There is one per date: choosing a date shows the Score Sheet bowled or imported on it, or a new empty one.
_Avoid_: Session, league night

**Game**:
One full game bowled by the **Player** on a **Score Sheet**, made up of ten **Frames** and a **Total**.
_Avoid_: Round, match

**Player**:
The single person a **Score Sheet** belongs to. Their name is optional and shown once at the top of the page, not on each **Game**. There are no teams.
_Avoid_: Bowler, team member

**Frame**:
One of the ten turns a **Player** takes in a **Game**: up to three **Balls** in five-pin, up to two in ten-pin, ending early on a **Strike** or **Spare**. Otherwise it is open. In the tenth **Frame**, a **Strike's** two bonus **Balls** or a **Spare's** one are bowled within it, each on a fresh rack once all the pins are down, instead of being taken from a later **Frame**. So the tenth **Frame** always takes three **Balls** in five-pin, and in ten-pin two when open, three after a **Strike** or **Spare**.
_Avoid_: Turn, box

**Ball**:
A single delivery within a **Frame**.
_Avoid_: Shot, throw

**Miss**:
A **Ball** that knocks down no pins.
_Avoid_: Missed shot, gutter

## Scoring

**Pinfall**:
The raw value of the pins knocked down by a **Ball**, before any bonus.
_Avoid_: Pins, points

**Strike**:
Knocking down all pins with the first **Ball** of a **Frame**, marked X. It is worth all the pins (15 in five-pin, 10 in ten-pin), and the next two **Balls** are added as a bonus.
_Avoid_: X

**Spare**:
Knocking down all pins with exactly two **Balls** of a **Frame**, marked /: the second **Ball** clears what the first left standing, even when the first is a **Miss**. It is worth all the pins, and the next one **Ball** is added as a bonus. Clearing the pins with the third **Ball** of a five-pin **Frame** is not a Spare and earns no bonus.
_Avoid_: Cover

**Frame Score**:
The points credited to a **Frame**, including any **Strike** or **Spare** bonus. Not shown on its own: each **Frame** shows its **Total**, which adds up the Frame Scores so far.

**Total**:
The **Player's** cumulative score through a **Frame**; the last **Frame's** Total is the **Game** score.
_Avoid_: Running score

**Total so far**:
A **Total** for a **Game** in progress: every **Ball** bowled counts, and a **Strike** or **Spare** counts its bonus **Balls** bowled so far. Two five-pin **Strikes** alone give 30 then 45; two ten-pin **Strikes** give 20 then 30. It becomes the **Total** once every **Ball** it waits on, in its **Frame** and the **Frames** before it, is bowled, and is shown dimmed until then.

**Variant**:
The set of scoring rules in use, either five-pin or ten-pin. A Variant defines exactly four things:
- its pins and what each is worth: five-pin has five pins worth 2, 3, 5, 3, 2; ten-pin has ten pins worth 1 each. All the pins together are worth those values added up (15 or 10), never a separately stored number;
- the most **Balls** a **Frame** takes when it ends without a **Strike** or **Spare**: three in five-pin, two in ten-pin;
- how many **Frames** a **Game** has: ten in both;
- the most **Balls** any **Frame** can take: three in both, in a tenth **Frame** of **Strikes**.

Chosen once per **Score Sheet**, before its first **Ball**; a new **Score Sheet** starts on five-pin.
_Avoid_: Mode, game type

## Saving

**Score File**:
A downloadable JSON file holding one or more **Score Sheets**, each with its date and **Variant**, exported to keep scores permanently and uploaded to restore them. Export asks whether to include only the **Score Sheet** on screen or every date's, when more than one date has scores. Uploading replaces every saved **Score Sheet**, on every date, with the file's, after a warning whenever any date has scores.
_Avoid_: Save file, backup

**Saved Score Sheets**:
The **Score Sheets** kept in this browser: one per date that **has scores**, plus the one open when the app was left. Choosing a date shows its saved **Score Sheet**; Reset and uploading a **Score File** change them. A convenience on one device, not durable: the **Score File** is.
_Avoid_: History, local backup

**Has scores**:
Said of a **Score Sheet** once any **Ball** has been bowled on it, a **Miss** included. Only then is it kept under its date among the **Saved Score Sheets**, and its **Variant** can no longer change.
