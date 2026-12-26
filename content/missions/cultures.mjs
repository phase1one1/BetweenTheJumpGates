// Original disputes inspired by By Any Means Necessary / Legacies / Dust to Dust /
// Day of the Dead. Sources, limits and separation of ritual fact from original custom:
// docs/reviews/b5-season-story-bible.md. These families do not represent every member of a race.
// P5 chapter 1 (2026-11-27): culture-elder is rewritten as side-elder in content/missions/chapter1.mjs; culture-body now follows it (version 5).
import {favour} from './standing.mjs';

export const cultureMissions = [
  {
    "id": "culture-house",
    "version": 19,
    "kind": "arc",
    "side": "narn",
    "title": "The house and its dependents",
    "contact": {
      "name": "Varo Senn",
      "role": "Centauri house broker",
      "systemId": "copper_exchange",
      "portId": "copper_exchange-port"
    },
    "premise": "A minor Centauri house cannot pay its creditors. Varo Senn can save its title by assigning its dependents’ contracts, but the dependents have found a neutral berth of their own.",
    "brief": {
      "job": "Decide on whose terms the house’s deeds are filed, then deliver them to the receiving office that will take them.",
      "success": "The deeds reach their receiving office at Babylon 5, and the filing is acknowledged.",
      "failure": "The deeds are lost before they are filed, or you abandon the mission.",
      "risks": [
        "lasting-choices",
        "faction-standing"
      ]
    },
    "stakes": "One hold unit of legal deeds. 280 cr per pilot. Free the workers, or set an end date to their debt. Successful service earns a personal basic Centauri Prime purchase license, including the Sentri hull; hull purchase still costs credits at that vendor.",
    "requirements": {
      "resolved": [
        "side-body"
      ],
      "minYear": 2261
    },
    "start": "deeds",
    "rewards": {
      "credits": 280,
      "failureCredits": 0,
      "licenses": [
        {
          "vendor": "centauri_prime",
          "level": 2
        }
      ],
      "poolFrom": "Varo Senn",
      "pool": [
        {"hull": "sentri", "odds": 50},
        {"outfit": "houseReactor", "grade": "Rare", "odds": 25},
        {"outfit": "houseDrive", "grade": "Rare", "odds": 25}
      ]
    },
    "nodes": {
      "deeds": {
        "title": "A title is not everyone in the house",
        "instruction": "Wait while the record is checked.",
        "text": "The available record is being checked.",
        "objective": {
          "type": "wait",
          "seconds": 0
        },
        "branches": [
          {
            "when": {
              "flag": "ch1.raiderLog",
              "equals": "garibaldi"
            },
            "next": "deedsWitness"
          }
        ],
        "onSuccess": "deedsDefault"
      },
      "filing": {
        "title": "File the protected agreement at Babylon 5",
        "instruction": "Carry the deeds to Babylon 5 and dock.",
        "text": "Carry the deeds to Babylon 5’s receiving office. The cook’s eldest boy has gone ahead on a passenger ship with his own contract, and he will wait for you there. Get the signed terms filed before Varo’s creditor files a different copy. The cook gets a copy of the release or the appeal terms once they are filed.",
        "hails": [
          {
            "id": "creditor",
            "speaker": "The creditor’s agent",
            "text": "My dear Captain. I speak for the gentleman to whom Varo Senn owes such a great deal of money. I have a corrected copy of those deeds, and a clerk on Babylon 5 who is ready to file it. I do hope you are not in any hurry.",
            "systemId": "copper_exchange",
            "trigger": {"kind": "presence"}
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "house-deeds",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "acknowledge",
        "onFailure": "lost"
      },
      "acknowledge": {
        "title": "What the title cost",
        "at": {"systemId": "copper_exchange", "portId": "copper_exchange-port"},
        "text": "Varo takes the filing receipt and reads it twice, as if it might say something kinder the second time. “So. The house survives. My grandfather would have asked at whose expense. Thank the gods he is dead.” Each household gets its own copy, so it can show exactly what the office agreed to enforce.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "receipt",
            "label": "Give each affected household a copy of the filed terms",
            "consequence": "The fee settles. The recorded arrangement remains available to later relief organizers.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "centauri-deeds-filed",
                "value": true
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "A missing deed protects nobody",
        "text": "The papers never reached the receiving office. Varo and counsel start the negotiation over, and until they finish, no filing protects anyone.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "tell",
            "label": "Notify the dependents and both receiving offices",
            "consequence": "No charter fee. No protected filing is recorded.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "centauri-deeds-filed",
                "value": false
              }
            ]
          }
        ]
      },
      "deedsDefault": {
        "title": "A title is not everyone in the house",
        "text": "Varo Senn’s small Centauri house has borrowed more money than it can pay back. The creditor will let him keep his title if he signs over the work contracts of everybody who serves the house.\n\n“If they take the house, do they get my children’s contracts too?” The cook lays the contracts on top of the deeds. Counsel can free the household to choose its own employer, or set an end date for the debt and give the workers a right to appeal.\n\nThe cook pushes a stray copy back into the pile. “The children keep their own copies. Which terms I put my name to, that’s mine to say.”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "release",
            "label": "Free the workers to choose a new employer",
            "consequence": "The workers choose their own employer. Varo’s creditor loses the claim on them.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Independent household release deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "released"
              },
              ...favour('civilian')
            ]
          },
          {
            "id": "bounded",
            "label": "Set an end date for the debt and name counsel",
            "consequence": "The workers stay until the date in the deed, with a counsel to turn to. Varo keeps a smaller title, and Centauri houses will hear that you were careful with it.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Bounded household repayment deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "bounded"
              },
              ...favour('centauri')
            ]
          }
        ]
      },
      "deedsWitness": {
        "title": "A title is not everyone in the house",
        "text": "Varo Senn’s small Centauri house has borrowed more money than it can pay back. The creditor will let him keep his title if he signs over the work contracts of everybody who serves the house.\n\n“If they take the house, do they get my children’s contracts too?” The cook lays the contracts on top of the deeds. Counsel can free the household to choose its own employer, or set an end date for the debt and give the workers a right to appeal.\n\nVaro sends the details to Vir, who replies by message: “Ah. Yes. Could you write a line for each person? One each. I can witness their copies. I can’t sign anybody’s choices for them. I’m not really supposed to sign anything, actually.”\n\nThe cook pushes a stray copy back into the pile. “The children keep their own copies. Which terms I put my name to, that’s mine to say.”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "release",
            "label": "Free the workers to choose a new employer",
            "consequence": "The workers choose their own employer. Varo’s creditor loses the claim on them.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Independent household release deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "released"
              },
              ...favour('civilian')
            ]
          },
          {
            "id": "bounded",
            "label": "Set an end date for the debt and name counsel",
            "consequence": "The workers stay until the date in the deed, with a counsel to turn to. Varo keeps a smaller title, and Centauri houses will hear that you were careful with it.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Bounded household repayment deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "bounded"
              },
              ...favour('centauri')
            ]
          }
        ]
      }
    }
  }
];
