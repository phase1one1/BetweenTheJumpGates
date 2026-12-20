// Original disputes inspired by By Any Means Necessary / Legacies / Dust to Dust /
// Day of the Dead. Sources, limits and separation of ritual fact from original custom:
// docs/reviews/b5-season-story-bible.md. These families do not represent every member of a race.
// P5 chapter 1 (2026-11-27): culture-elder is rewritten as side-elder in content/missions/chapter1.mjs; culture-body now follows it (version 5).
export const cultureMissions = [
  {
    "id": "culture-house",
    "version": 14,
    "kind": "arc",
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
      "success": "The deeds reach their receiving office, at Babylon 5 or Centauri Prime, and the filing is acknowledged.",
      "failure": "The deeds are lost before they are filed, or you abandon the mission.",
      "risks": [
        "lasting-choices",
        "faction-standing"
      ]
    },
    "stakes": "One hold unit of legal deeds. 280 cr per pilot. Buy an independent release for 65 cr up front, accept a witnessed repayment term without an up-front cost, or side with the house’s creditor. Successful service earns a personal basic Centauri Prime purchase license, including the Sentri hull; hull purchase still costs credits at that vendor.",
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
      ]
    },
    "nodes": {
      "deeds": {
        "title": "A title is not everyone in the house",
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
        "text": "Carry the deeds to Babylon 5’s receiving office. The waiting room there still loops the first Voice of the Resistance broadcast; the clerks say it’s for luck. Ivanova, hollow-eyed, in a war room the size of a cupboard: “You can kill us, you can bomb our colonies, destroy our ships, murder innocent civilians, but you cannot kill the truth.” The cook’s eldest boy stops in front of the screen with his own contract held to his chest and stays until it ends. The dependents have their own passenger bookings. Your job is to get the signed terms filed before a creditor swaps in another copy. Give the cook a copy of the release or the appeal terms once they are filed.",
        "objective": {
          "type": "deliver",
          "cargo": "house-deeds",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "acknowledge",
        "onFailure": "lost"
      },
      "creditor": {
        "alert": "At the receiving office the creditor’s clerks speak quietly of hulls that were never on any schedule.",
        "title": "Return the unchanged deeds to the creditor",
        "text": "Deliver the original contracts to the Centauri Prime receiving office. Varo has sent word to the dependents: the house no longer stands behind their neutral berth. The cook’s copy shows the transfer in plain type. The creditor can now sell their work contracts on to any employer.",
        "objective": {
          "type": "deliver",
          "cargo": "house-deeds",
          "systemId": "centauri_prime",
          "portId": "centauri_prime-port"
        },
        "onSuccess": "acknowledge",
        "onFailure": "lost"
      },
      "acknowledge": {
        "title": "What the title cost",
        "text": "Varo takes the filing receipt and reads it twice, as if it might say something kinder the second time. “So. The house survives. My grandfather would have asked at whose expense. Thank the gods he is dead.” Each household gets its own copy, so it can show exactly what the office agreed to enforce.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "receipt",
            "label": "Give each affected household a copy of the filed terms",
            "consequence": "The fee and disclosed supplement settle. The recorded arrangement remains available to later relief organizers.",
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
            "consequence": "No charter fee. An up-front release bond, if paid, remains spent; no protected filing is recorded.",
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
        "text": "“If they take the house, do they get my children’s contracts too?” The cook lays the work contracts the creditor wants on top of the deeds. Counsel can free the household to choose its own employer, or set an end date for the debt and give the workers a right to appeal.\n\nThe cook pushes a stray copy back into the pile. “The children keep their own copies. Which terms I put my name to, that’s mine to say.”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "narn",
            "label": "Free the workers with backing from Ta’Ren’s niece",
            "when": {
              "flag": "side.elder",
              "equals": "passage"
            },
            "consequence": "The workers choose their new employer. Ta’Ren’s niece pays the bond, so you can file the release at Babylon 5 without paying up front.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Reciprocal household release deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "reciprocal"
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": 2
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ],
            "requirement": "Requires bringing the kitchen workers home in “What an elder owes”."
          },
          {
            "id": "release",
            "label": "Free the workers to choose a new employer",
            "consequence": "The workers choose their own employer. You pay the 65 cr bond now, and the wing can earn the full 280 cr filing fee.",
            "next": "filing",
            "effects": [
              {
                "type": "credits",
                "amount": -65,
                "timing": "immediate",
                "scope": "actor"
              },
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
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          },
          {
            "id": "bounded",
            "label": "Set an end date for the debt and name counsel",
            "consequence": "The work obligation ends on the date in the deed. Until then the workers can take a dispute to the counsel named there. Varo keeps a reduced title. No up-front cost.",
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
              {
                "type": "reputation",
                "faction": "centauri",
                "amount": 2
              }
            ]
          },
          {
            "id": "creditor",
            "label": "Let the creditor transfer the workers’ contracts",
            "consequence": "The creditor can assign the workers to a new employer, and the offer of a neutral berth lapses. Varo keeps the house title. 90 cr extra per pilot.",
            "next": "creditor",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Creditor-controlled dependent contracts",
                "quantity": 1
              },
              {
                "type": "credits",
                "amount": 90
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "assigned"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -4
              }
            ]
          }
        ]
      },
      "deedsWitness": {
        "title": "A title is not everyone in the house",
        "text": "“If they take the house, do they get my children’s contracts too?” The cook lays the work contracts the creditor wants on top of the deeds. Counsel can free the household to choose its own employer, or set an end date for the debt and give the workers a right to appeal.\n\nVaro sends the details to Vir, who replies by message: “Ah. Yes. Could you write a line for each person? One each. I can witness their copies. I can’t sign anybody’s choices for them. I’m not really supposed to sign anything, actually.”\n\nThe cook pushes a stray copy back into the pile. “The children keep their own copies. Which terms I put my name to, that’s mine to say.”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "narn",
            "label": "Free the workers with backing from Ta’Ren’s niece",
            "when": {
              "flag": "side.elder",
              "equals": "passage"
            },
            "consequence": "The workers choose their new employer. Ta’Ren’s niece pays the bond, so you can file the release at Babylon 5 without paying up front.",
            "next": "filing",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Reciprocal household release deeds",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "reciprocal"
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": 2
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ],
            "requirement": "Requires bringing the kitchen workers home in “What an elder owes”."
          },
          {
            "id": "release",
            "label": "Free the workers to choose a new employer",
            "consequence": "The workers choose their own employer. You pay the 65 cr bond now, and the wing can earn the full 280 cr filing fee.",
            "next": "filing",
            "effects": [
              {
                "type": "credits",
                "amount": -65,
                "timing": "immediate",
                "scope": "actor"
              },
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
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          },
          {
            "id": "bounded",
            "label": "Set an end date for the debt and name counsel",
            "consequence": "The work obligation ends on the date in the deed. Until then the workers can take a dispute to the counsel named there. Varo keeps a reduced title. No up-front cost.",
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
              {
                "type": "reputation",
                "faction": "centauri",
                "amount": 2
              }
            ]
          },
          {
            "id": "creditor",
            "label": "Let the creditor transfer the workers’ contracts",
            "consequence": "The creditor can assign the workers to a new employer, and the offer of a neutral berth lapses. Varo keeps the house title. 90 cr extra per pilot.",
            "next": "creditor",
            "effects": [
              {
                "type": "cargo",
                "id": "house-deeds",
                "name": "Creditor-controlled dependent contracts",
                "quantity": 1
              },
              {
                "type": "credits",
                "amount": 90
              },
              {
                "type": "flag",
                "key": "centauri-dependents",
                "value": "assigned"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -4
              }
            ]
          }
        ]
      }
    }
  }
];
