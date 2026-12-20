// Frozen pre-canon v1 authored catalog for historical behavior and old-save tests.
// Current production content is separately validated by canon and v2 catalog tests.
import {testBrief} from '../test-brief.mjs';
const legacyCatalog = [
  {
    "id": "campaign-berth",
    "version": 1,
    "kind": "campaign",
    "title": "01 · The first berth",
    "contact": {
      "name": "Mara Venn",
      "role": "Dock coordinator",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Mara needs a replacement loader governor delivered to New Harbor. Her employer wants the failed unit signed off as operator error.",
    "stakes": "One cargo hold unit. No planned combat. Your report changes dockworkers’ trust and New Harbor’s machine-spares prices. Each participating pilot earns 95 cr on delivery; no payment if the shipment is lost.",
    "requirements": {
      "resolved": [],
      "minYear": 2258,
      "maxYear": 2258
    },
    "start": "charter",
    "rewards": {
      "credits": 95,
      "failureCredits": 0
    },
    "nodes": {
      "charter": {
        "title": "A machine, and someone to blame",
        "text": "“The loader caught Jessa’s hand,” Mara says. “The company calls that training failure. Take the replacement first. Then decide whose account you will sign.” The equipment goes in the accepting pilot’s hold; wingmates can fly escort and share the charter payment.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "carry",
            "label": "Carry the replacement governor",
            "consequence": "Reserve one hold unit. Deliver it to New Harbor Exchange; the report comes after the dock is safe.",
            "next": "delivery",
            "effects": [
              {
                "type": "cargo",
                "id": "berth-governor",
                "name": "Loader safety governor",
                "quantity": 1
              }
            ]
          },
          {
            "id": "decline",
            "label": "Do not take this charter",
            "consequence": "No cargo or payment. Mara finds another carrier; the story continues without your endorsement.",
            "next": "failure"
          }
        ]
      },
      "delivery": {
        "title": "Deliver the governor to New Harbor",
        "text": "Plot New Harbor, jump through the gate, and dock at New Harbor Exchange. The carrier must keep the governor aboard. The receiving clerk is waiting for the carrier at the Exchange.",
        "objective": {
          "type": "deliver",
          "cargo": "berth-governor",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "report",
        "onFailure": "lost"
      },
      "report": {
        "title": "What goes in the accident report?",
        "text": "Jessa’s glove is still caught in the old loader. The supervisor offers lower machine-spares prices if you sign “operator error.” Mara can keep her job by saying nothing. Jessa asks that you at least refuse to blame her.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "truth",
            "label": "Record the governor failure and Jessa’s account",
            "consequence": "Workers trust you. Machine spares at New Harbor are priced 5% below their usual rates as the repaired dock returns to work; Mara’s relationship with management becomes strained.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mara-report",
                "value": "truth"
              },
              {
                "type": "flag",
                "key": "dockworkers-trust",
                "value": true
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "machine-spares",
                "multiplier": 0.95
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          },
          {
            "id": "company",
            "label": "Sign the company’s operator-error account",
            "consequence": "The company pays a 25 cr supplement per participating pilot. Machine spares at New Harbor are priced 10% below their usual rates. Jessa loses her claim; workers remember your signature.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mara-report",
                "value": "company"
              },
              {
                "type": "flag",
                "key": "dockworkers-trust",
                "value": false
              },
              {
                "type": "credits",
                "amount": 25
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          },
          {
            "id": "limited",
            "label": "Certify the repair, refuse to assign blame",
            "consequence": "The charter pays normally. Mara keeps a defensible technical record, but Jessa receives no public vindication.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mara-report",
                "value": "limited"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 1
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "The empty loading bay",
        "text": "The replacement did not arrive. Mara will not invent a successful delivery. Jessa’s crew must wait for another carrier; your next job begins with that failure acknowledged.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "answer",
            "label": "Tell Mara the governor was lost",
            "consequence": "No charter fee. The loader remains out of service; machine spares at New Harbor are priced 10% above their usual rates.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "mara-report",
                "value": "lost"
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "machine-spares",
                "multiplier": 1.1
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-passenger",
    "version": 1,
    "kind": "campaign",
    "title": "02 · The passenger’s name",
    "contact": {
      "name": "Iona Vale",
      "role": "Passenger seeking independent counsel",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "An adult human telepath has a legal consultation on a neutral station. Her recruiter insists the appointment is unnecessary.",
    "stakes": "Escort Iona’s passenger ferry from New Harbor Exchange to its jump lane, then meet its arrival at Babylon 5. 120 cr per participating pilot; no success payment if the ferry is lost. An optional independent filing costs the choosing pilot 15 cr up front.",
    "requirements": {
      "resolved": [
        "campaign-berth"
      ],
      "minYear": 2258,
      "maxYear": 2258
    },
    "start": "consent",
    "rewards": {
      "credits": 120,
      "failureCredits": 0
    },
    "nodes": {
      "consent": {
        "title": "Ask the passenger",
        "text": "Iona has been told that joining the Corps, taking suppressants, or accepting punishment are her legal prospects. She wants someone independent to explain the consequences. “I’m not asking you to make me disappear. I’m asking who gets to decide.”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "counsel",
            "label": "Escort Iona to the independent consultation",
            "consequence": "Protect her ferry. No planned gunfight: a recruiter’s demand does not make their ship a lawful target.",
            "next": "jurisdiction",
            "effects": [
              {
                "type": "flag",
                "key": "iona-first-choice",
                "value": "counsel"
              }
            ]
          },
          {
            "id": "recruiter",
            "label": "Accept the recruiter’s supervised appointment instead",
            "consequence": "Iona agrees to hear counsel with a Corps observer present. She retains her own berth and passage, but will remember that you accepted surveillance.",
            "next": "jurisdiction",
            "effects": [
              {
                "type": "flag",
                "key": "iona-first-choice",
                "value": "supervised"
              },
              {
                "type": "credits",
                "amount": 20
              }
            ]
          },
          {
            "id": "refuse",
            "label": "Refuse to act as either side’s escort",
            "consequence": "No fee. Iona seeks another captain; later encounters begin without an earned relationship.",
            "next": "failure"
          }
        ]
      },
      "depart": {
        "title": "Cover the ferry’s departure",
        "text": "Fly with Iona’s ferry from the Exchange to the marked jump lane. Its captain has received the agreed release. Stay close enough to witness the departure; wingmates can screen its path or hold the lane.",
        "enter": [
          {
            "type": "spawn",
            "group": "iona-departure",
            "systemId": "new_harbor",
            "position": [
              350,
              80,
              950
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Iona’s passenger ferry",
                "role": "passenger-ferry"
              }
            ],
            "route": {
              "destination": [
                0,
                80,
                2700
              ],
              "speed": 52
            },
            "formation": "loose",
            "hostile": false
          }
        ],
        "objective": {
          "type": "escort",
          "group": "iona-departure",
          "systemId": "new_harbor",
          "destination": [
            0,
            80,
            2700
          ],
          "radius": 180,
          "minSurvivors": 1
        },
        "timeout": 240,
        "onSuccess": "crossing",
        "onFailure": "lost"
      },
      "crossing": {
        "title": "Follow the ferry’s booked crossing",
        "text": "The ferry captain confirms the New Harbor departure and enters the booked crossing. Follow to Epsilon and meet its arrival near the marked rendezvous.",
        "objective": {
          "type": "travel",
          "systemId": "epsilon",
          "position": [
            400,
            80,
            2200
          ],
          "radius": 700
        },
        "onSuccess": "appointment",
        "enter": [
          {
            "type": "transit",
            "group": "iona-departure",
            "systemId": "epsilon",
            "position": [
              400,
              80,
              2200
            ],
            "route": {
              "destination": [
                250,
                80,
                450
              ],
              "speed": 55
            }
          }
        ]
      },
      "appointment": {
        "title": "Complete the station handoff",
        "text": "Dock at Babylon 5. Iona’s ferry continues to its receiving berth, and she goes to the consultation under the terms she agreed to at New Harbor.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "thanks"
      },
      "thanks": {
        "title": "A choice she can live with",
        "text": "Iona returns with questions instead of a miraculous cure. She will consider training, but wants time. “Can you stand hearing no from someone you helped?”",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "respect",
            "label": "Tell her the decision remains hers",
            "consequence": "120 cr per participating pilot. Iona survives the crossing and knows you respect her right to make the next decision.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "iona-alive",
                "value": true
              },
              {
                "type": "flag",
                "key": "iona-trust",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "A passenger service did not arrive",
        "text": "The ferry was lost before its safe handoff. The receiving clerk has left Iona’s appointment open, waiting for a passenger who will not arrive. Counsel asks for an honest account of the crossing.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "report",
            "label": "File the passenger loss honestly",
            "consequence": "No success fee. Iona’s later role cannot be assumed to have survived.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "iona-alive",
                "value": false
              },
              {
                "type": "flag",
                "key": "iona-trust",
                "value": false
              }
            ]
          }
        ]
      },
      "jurisdiction": {
        "title": "The recruiter’s hold notice",
        "text": "The recruiter has filed a hold notice on Iona’s booking, claiming she already accepted a supervised appointment. Iona disputes the signature. An independent clerk can witness a limited release; the recruiter will also lift the hold if an observer accompanies the consultation. Neither demand gives you a reason to shoot the recruiter’s ship.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "clerk",
            "label": "Pay 15 cr for an independent witnessed release",
            "consequence": "You pay 15 cr now. The ferry departs under independent counsel’s limited clearance; Iona’s associates remain off the recruiter’s register.",
            "next": "depart",
            "effects": [
              {
                "type": "credits",
                "amount": -15,
                "timing": "immediate",
                "scope": "actor"
              },
              {
                "type": "flag",
                "key": "iona-first-choice",
                "value": "independent"
              }
            ]
          },
          {
            "id": "observer",
            "label": "Let Iona accept an observer for this appointment only",
            "consequence": "No up-front cost. Iona consents to a limited supervised consultation to keep the booking; the recruiter gains no blanket release of her associates’ names.",
            "next": "depart",
            "effects": [
              {
                "type": "flag",
                "key": "iona-first-choice",
                "value": "limited-observer"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-orders",
    "version": 3,
    "resolutionYear": 2259,
    "kind": "campaign",
    "title": "03 · Orders after midnight",
    "contact": {
      "name": "Tomas Rusk",
      "role": "Customs officer",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "A customs officer needs a defective-seal manifest corroborated at New Harbor. As the clerk hands over the record, President Santiago’s assassination changes the meaning of an ordinary inspection.",
    "stakes": "One hold unit on the return journey. 150 cr per participating pilot. An undeclared evidentiary copy risks confiscation; registering it preserves lawful passage but exposes witnesses during Clark’s succession.",
    "requirements": {
      "resolved": [
        "campaign-passenger"
      ],
      "minYear": 2258,
      "maxYear": 2259
    },
    "start": "collect",
    "rewards": {
      "credits": 150,
      "failureCredits": 0
    },
    "nodes": {
      "collect": {
        "title": "Collect the original dock record",
        "text": "Rusk wants the physical maintenance record held at New Harbor Exchange. “A clean database entry is not proof the seal was replaced.” Dock there; the clerk will release the sealed original into one free hold unit.",
        "objective": {
          "type": "dock",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "news"
      },
      "news": {
        "title": "Santiago is dead",
        "text": "The clerk hands over the authenticated record as the port wire confirms President Santiago has been killed. Vice President Clark assumes the presidency. Rusk receives a new preservation order demanding the names behind disputed records. This copy contains Jessa’s testimony and other workers’ identities; he still trusts the official seal.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "register",
            "label": "Register the full record for lawful delivery",
            "consequence": "No customs-evasion requirement. Witness names enter the official case; Rusk owes you a properly documented hearing.",
            "next": "declared",
            "effects": [
              {
                "type": "cargo",
                "id": "orders-record",
                "register": true
              },
              {
                "type": "flag",
                "key": "rusk-record",
                "value": "official"
              }
            ]
          },
          {
            "id": "independent",
            "label": "Carry an undeclared copy to independent counsel",
            "consequence": "Return to Babylon 5 without the shipment being detected. Confiscation ends the delivery; counsel can preserve witnesses outside the new order.",
            "next": "quiet",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-record",
                "value": "independent"
              }
            ]
          },
          {
            "id": "surrender",
            "label": "Surrender the copy and refuse the new terms",
            "consequence": "No charter payment. You keep your permits but lose the local evidence; later resistance begins without it.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-record",
                "value": "surrendered"
              },
              {
                "type": "year",
                "value": 2259
              }
            ]
          }
        ],
        "enter": [
          {
            "type": "cargo",
            "id": "orders-record",
            "name": "Authenticated dock safety records",
            "quantity": 1,
            "contraband": true,
            "inspection": "patrol"
          }
        ]
      },
      "declared": {
        "title": "File the record at Babylon 5",
        "text": "Return to Epsilon and dock at Babylon 5. Rusk receives the registered evidence through the station office. The preservation order becomes part of his own paper trail.",
        "objective": {
          "type": "deliver",
          "cargo": "orders-record",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "settle",
        "onFailure": "seized"
      },
      "quiet": {
        "title": "Bring the undeclared evidence to counsel",
        "text": "Return to Epsilon and dock at Babylon 5. Ordinary customs detection remains a real risk. Wingmates can protect the carrier, but cannot erase a checkpoint’s detection by flying ahead. A marked inspection cutter covers the direct arrival lane. Stay more than 420 m from it with the undeclared shipment; take a wider route to the berth.",
        "objective": {
          "type": "smuggle",
          "cargo": "orders-record",
          "systemId": "epsilon",
          "portId": "station",
          "mustAvoidDetection": true,
          "detectorGroup": "record-customs",
          "detectionRadius": 420
        },
        "onSuccess": "settle",
        "onFailure": "seized",
        "enter": [
          {
            "type": "spawn",
            "group": "record-customs",
            "systemId": "epsilon",
            "position": [
              200,
              80,
              1500
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Preservation-order records inspector",
                "role": "customs-checkpoint",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ]
      },
      "settle": {
        "title": "The order outlives the signature",
        "text": "The recipient accepts the authenticated record. Rusk quietly retains the order authorizing the demand. Months pass into 2259: Clark’s government is now an enduring fact, and your first choice about its authority has been recorded.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "continue",
            "label": "Keep Rusk’s receipt and move on",
            "consequence": "150 cr per participating pilot. The record’s route will matter when Rusk is asked to inspect a sanctuary.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-evidence-survived",
                "value": true
              },
              {
                "type": "year",
                "value": 2259
              }
            ]
          }
        ]
      },
      "seized": {
        "title": "An evidence chain broken",
        "text": "The record was lost or detected before delivery. Rusk records the failed handoff rather than inventing a complete case. The new government’s demand still stands.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "acknowledge",
            "label": "Accept the failed delivery and preserve the receipt",
            "consequence": "No fee. Rusk can later testify about the order, but not corroborate this lost evidence.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-evidence-survived",
                "value": false
              },
              {
                "type": "year",
                "value": 2259
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-refugees",
    "version": 2,
    "kind": "campaign",
    "title": "04 · The places on the list",
    "contact": {
      "name": "Ta’Ren",
      "role": "Narn relief custodian",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "After the Narn defeat, Ta’Ren has permission to evacuate one relief transport. Centauri broker Varo Senn offers to finance its reception if you help bury his weapons invoices.",
    "stakes": "Combat-capable escort recommended: one relief carrier faces two raider fighters. 240 cr per participating pilot. A 60 cr settlement deduction funds independent berths if you reject Varo. The Fall of Narn is fixed history; these passengers are not.",
    "requirements": {
      "resolved": [
        "campaign-orders"
      ],
      "minYear": 2259,
      "maxYear": 2259
    },
    "start": "rendezvous",
    "rewards": {
      "credits": 240,
      "failureCredits": 0
    },
    "nodes": {
      "rendezvous": {
        "title": "Reach Narn departure control",
        "text": "Travel to Narn’s marked departure staging area. Ta’Ren is holding the relief transport at its berth until you authorize launch. Assemble your wing before sending clearance. Your task is to protect this civilian departure, not win the war or attack Centauri traffic indiscriminately.",
        "objective": {
          "type": "travel",
          "systemId": "narn",
          "position": [
            450,
            80,
            1000
          ],
          "radius": 700
        },
        "onSuccess": "departure"
      },
      "departure": {
        "title": "The relief departure",
        "text": "Ta’Ren is holding the transport at its departure berth while your wing assembles. Two raider fighters are expected along its public departure lane. Take time to get the pilots you want beside you into position at Narn, then authorize launch.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "launch",
            "label": "Start escorted departure",
            "consequence": "The relief transport departs now; two Frazi raiders attack. One enrolled pilot may launch without waiting for every member.",
            "next": "escort"
          }
        ]
      },
      "escort": {
        "title": "Keep the relief transport moving",
        "text": "Raiders have followed the transport’s public relief clearance. Protect it to the jump lane. One pilot can cover its rear while others intercept the two fighters. The carrier’s survival is mandatory; destroying every attacker is not.",
        "enter": [
          {
            "type": "spawn",
            "group": "narn-relief",
            "systemId": "narn",
            "position": [
              450,
              80,
              1000
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Ta’Ren’s relief transport",
                "role": "refugee-ferry"
              }
            ],
            "route": {
              "destination": [
                0,
                80,
                2750
              ],
              "speed": 50
            },
            "formation": "loose",
            "hostile": false
          },
          {
            "type": "spawn",
            "group": "relief-raiders",
            "systemId": "narn",
            "position": [
              1200,
              160,
              1600
            ],
            "ships": [
              {
                "hullId": "frazi",
                "name": "Relief-route raider",
                "role": "attacker",
                "count": 2
              }
            ],
            "hostile": true,
            "attackGroup": "narn-relief",
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "escort",
          "group": "narn-relief",
          "systemId": "narn",
          "destination": [
            0,
            80,
            2750
          ],
          "radius": 200,
          "minSurvivors": 1
        },
        "timeout": 240,
        "onSuccess": "berths",
        "onFailure": "lost"
      },
      "berths": {
        "title": "Varo’s price for an open door",
        "text": "The transport reaches its booked crossing. Varo offers reception bonds in exchange for calling his wartime invoices ordinary commercial paperwork. Ta’Ren’s niece objects: “You can buy us beds. You cannot buy what happened.” You can instead pay a smaller independent berth bond from this charter.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "independent",
            "label": "Fund independent reception · deduct 60 cr from the fee",
            "consequence": "Each pilot earns 180 cr net. Refugees keep their testimony; medical supplies at Copper Exchange are priced 10% below their usual rates as a relief network forms.",
            "next": "receive",
            "effects": [
              {
                "type": "credits",
                "amount": -60
              },
              {
                "type": "flag",
                "key": "refugee-berths",
                "value": "independent"
              },
              {
                "type": "flag",
                "key": "varo-debt",
                "value": false
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "medical-supplies",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": 3
              }
            ]
          },
          {
            "id": "varo",
            "label": "Accept Varo’s bond and certify the invoices",
            "consequence": "Full charter payment and financed beds. Varo holds a favor, and Ta’Ren’s niece knows you laundered his account.",
            "next": "receive",
            "effects": [
              {
                "type": "flag",
                "key": "refugee-berths",
                "value": "varo"
              },
              {
                "type": "flag",
                "key": "varo-debt",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "centauri",
                "amount": 2
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": -1
              }
            ]
          }
        ]
      },
      "receive": {
        "title": "Confirm reception at Babylon 5",
        "text": "Return to Epsilon and dock at Babylon 5 to confirm the booked transport’s reception. Ta’Ren has booked their own passenger service; your reception bond must be confirmed before its receiving window closes.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "survivors"
      },
      "survivors": {
        "title": "Names, rather than numbers",
        "text": "Ta’Ren keeps a copy of the surviving passenger list. His niece sets up an assistance desk that will remember how those places were paid for. Nobody asks you to pretend this one crossing saved Narn.",
        "enter": [
          {
            "type": "flag",
            "key": "narn-relief-survived",
            "value": true
          }
        ],
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "close",
            "label": "Leave the passenger list with the families",
            "consequence": "The convoy survives and the chosen berth arrangement persists into later sanctuary and asylum decisions.",
            "next": "success"
          }
        ]
      },
      "lost": {
        "title": "The unclaimed berth bonds",
        "text": "The relief transport was lost before reaching the jump lane. Ta’Ren cannot accept a success report. The remaining families will need a different route.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Record the loss without calling it a rescue",
            "consequence": "No success fee. The later evacuation cannot count on this transport or its network.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "narn-relief-survived",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-sanctuary",
    "version": 2,
    "resolutionYear": 2260,
    "kind": "campaign",
    "title": "05 · A room with a door",
    "contact": {
      "name": "Mara Venn",
      "role": "Relief berth organizer",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "A New Harbor clinic needs a refuge room supplied. A patron will pay, provided residents surrender their names and medical histories.",
    "stakes": "One cargo hold unit. 180 cr per participating pilot. An independent room’s 40 cr fee is deducted from each pilot’s settlement; a confidential supply route risks customs detection.",
    "requirements": {
      "resolved": [
        "campaign-refugees"
      ],
      "minYear": 2259,
      "maxYear": 2259
    },
    "start": "terms",
    "rewards": {
      "credits": 180,
      "failureCredits": 0
    },
    "nodes": {
      "terms": {
        "title": "Who holds the key?",
        "text": "Mara can open one room, not an entire hospital. The patron’s form asks for every resident’s associates. The clinic’s consent advocate refuses a blanket release. Your earlier berth decisions affect who will vouch for a different arrangement.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "workers",
            "label": "Call in the dockworkers’ favor",
            "when": {
              "flag": "dockworkers-trust",
              "equals": true
            },
            "consequence": "Workers underwrite an independent room. Full charter fee; the residents keep control of their medical records.",
            "next": "declared",
            "effects": [
              {
                "type": "flag",
                "key": "clinic-charter",
                "value": "independent"
              },
              {
                "type": "cargo",
                "id": "clinic-supplies",
                "name": "Clinic privacy screens and sterile supplies",
                "quantity": 1
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ],
            "requirement": "Requires recording the governor failure and Jessa’s account in “The first berth”."
          },
          {
            "id": "bond",
            "label": "Underwrite the room · deduct 40 cr from the fee",
            "consequence": "Always available. Each pilot earns 140 cr net; privacy does not depend on having won an earlier favor.",
            "next": "declared",
            "effects": [
              {
                "type": "credits",
                "amount": -40
              },
              {
                "type": "flag",
                "key": "clinic-charter",
                "value": "independent"
              },
              {
                "type": "cargo",
                "id": "clinic-supplies",
                "name": "Clinic privacy screens and sterile supplies",
                "quantity": 1
              }
            ]
          },
          {
            "id": "patron",
            "label": "Accept the patron’s disclosure conditions",
            "consequence": "Full fee and lawful delivery. The clinic opens with resident names on a patron-controlled register.",
            "next": "declared",
            "effects": [
              {
                "type": "flag",
                "key": "clinic-charter",
                "value": "registered"
              },
              {
                "type": "cargo",
                "id": "clinic-supplies",
                "name": "Patron-funded clinic supplies",
                "quantity": 1
              },
              {
                "type": "reputation",
                "faction": "earth",
                "amount": 1
              }
            ]
          },
          {
            "id": "quiet",
            "label": "Use an unregistered relief consignment",
            "consequence": "Full fee if undetected. The clinic receives confidential supplies; detection can shut this delivery down.",
            "next": "quiet",
            "effects": [
              {
                "type": "flag",
                "key": "clinic-charter",
                "value": "confidential"
              },
              {
                "type": "cargo",
                "id": "clinic-supplies",
                "name": "Unregistered clinic consignment",
                "quantity": 1,
                "contraband": true,
                "inspection": "patrol"
              }
            ]
          }
        ]
      },
      "declared": {
        "title": "Supply the New Harbor clinic",
        "text": "Jump to New Harbor and dock at the Exchange with the clinic consignment. Keep one hold unit available for the consignment.",
        "objective": {
          "type": "deliver",
          "cargo": "clinic-supplies",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "opened",
        "onFailure": "closed"
      },
      "quiet": {
        "title": "Bring the confidential consignment through",
        "text": "Carry the shipment to New Harbor Exchange without customs detection. Choose this route for privacy only if you accept the declared risk; it is not a mandatory stealth tutorial. A marked mobile customs inspector covers the direct arrival lane. Stay more than 420 m from that ship with the undeclared shipment; take a wider route to the berth.",
        "objective": {
          "type": "smuggle",
          "cargo": "clinic-supplies",
          "systemId": "new_harbor",
          "portId": "harbor",
          "mustAvoidDetection": true,
          "detectorGroup": "clinic-customs",
          "detectionRadius": 420
        },
        "onSuccess": "opened",
        "onFailure": "closed",
        "enter": [
          {
            "type": "spawn",
            "group": "clinic-customs",
            "systemId": "new_harbor",
            "position": [
              200,
              80,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "New Harbor mobile customs inspector",
                "role": "customs-checkpoint",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ]
      },
      "opened": {
        "title": "The first resident chooses the lock",
        "text": "The clinic opens. The advocate insists that the door can be locked from the inside. News of new security organizations on Earth makes the register you did—or did not—create suddenly more important. Time passes into 2260. Medical supplies at New Harbor are now priced 10% below their usual rates.",
        "enter": [
          {
            "type": "flag",
            "key": "clinic-open",
            "value": true
          },
          {
            "type": "price",
            "systemId": "new_harbor",
            "commodityId": "medical-supplies",
            "multiplier": 0.9
          },
          {
            "type": "year",
            "value": 2260
          }
        ],
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "handoff",
            "label": "Leave the room in the residents’ hands",
            "consequence": "Your charter pays with the stated deduction, if any. The clinic and its privacy terms persist into the next episode.",
            "next": "success"
          }
        ]
      },
      "closed": {
        "title": "A room that could not open",
        "text": "The supplies were lost or confiscated. Mara keeps the residents out of the unfinished room. Time passes into 2260; the next crisis begins with fewer safe berths.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "honest",
            "label": "Tell the residents the room is unavailable",
            "consequence": "No charter fee. Medical supplies at New Harbor are priced 15% above their usual rates; later rescue has an independent fallback.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "clinic-open",
                "value": false
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "medical-supplies",
                "multiplier": 1.15
              },
              {
                "type": "year",
                "value": 2260
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-nightwatch",
    "version": 2,
    "kind": "campaign",
    "title": "06 · A uniform at the door",
    "contact": {
      "name": "Tomas Rusk",
      "role": "Customs officer under new orders",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "Nightwatch wants the clinic register. Rusk has signed the inspection order before discovering who will disappear under it.",
    "stakes": "A combat-capable ship is recommended. Disable a single armed coercion cutter to preserve its order archive, or destroy it to stop the pursuit faster. 260 cr per pilot; evidence, the clinic and Rusk’s future depend on the outcome. On success, each enrolled pilot also receives one armor-plating outfit: Regular 80%, Rare 15%, Unique 5%. Oversize rewards wait for collection at the issuing berth.",
    "requirements": {
      "resolved": [
        "campaign-sanctuary"
      ],
      "minYear": 2260,
      "maxYear": 2260
    },
    "start": "door",
    "rewards": {
      "credits": 260,
      "failureCredits": 0,
      "rewardFamily": "plating",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      }
    },
    "nodes": {
      "door": {
        "title": "The order has Rusk’s signature",
        "text": "Rusk lays a new directive beside the old preservation receipt. “I thought I could keep this lawful.” Mara says a private cutter has already threatened to fire on a clinic shuttle. Its archive can show who issued the threat. Rusk can give the families a lawful transfer while you stop the cutter—or you can hand over the register.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "sources",
            "label": "Use the independent evidence chain to protect the residents",
            "when": {
              "all": [
                {
                  "flag": "rusk-record",
                  "equals": "independent"
                },
                {
                  "flag": "rusk-evidence-survived",
                  "equals": true
                }
              ]
            },
            "consequence": "Counsel can authenticate the earlier record without exposing its workers. Disable the armed cutter for a 30 cr evidentiary supplement per pilot.",
            "next": "approach",
            "effects": [
              {
                "type": "flag",
                "key": "nightwatch-choice",
                "value": "protect"
              },
              {
                "type": "credits",
                "amount": 30
              }
            ],
            "requirement": "Requires delivering the undeclared copy to independent counsel in “Orders after midnight”. Registering the full record provides a lawful case instead of this independent evidence chain."
          },
          {
            "id": "protect",
            "label": "Protect the residents and recover the cutter’s order archive",
            "consequence": "Intercept and disable the armed cutter. Killing it destroys the best local evidence; a failed interception leaves the residents exposed.",
            "next": "approach",
            "effects": [
              {
                "type": "flag",
                "key": "nightwatch-choice",
                "value": "protect"
              }
            ]
          },
          {
            "id": "force",
            "label": "Stop the armed pursuit by force",
            "consequence": "Destroy the cutter. The residents get time to leave, but its archive and crew testimony are lost.",
            "next": "approach",
            "effects": [
              {
                "type": "flag",
                "key": "nightwatch-choice",
                "value": "destroy"
              }
            ]
          },
          {
            "id": "comply",
            "label": "Deliver the register instead",
            "consequence": "The authorities pay a 50 cr processing fee. The clinic loses its protected status and Rusk remains inside the machinery he doubts.",
            "next": "compliance",
            "effects": [
              {
                "type": "cargo",
                "id": "clinic-register",
                "name": "Clinic resident register",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "nightwatch-choice",
                "value": "comply"
              }
            ]
          }
        ]
      },
      "approach": {
        "title": "Reach the cutter’s interception lane",
        "text": "Meet the armed cutter away from the port’s protected approach. Rusk has transmitted the residents’ temporary transfer clearance. The cutter is attacking in defiance of it; this is a specific threat, not permission to shoot ordinary Earth traffic.",
        "objective": {
          "type": "travel",
          "systemId": "new_harbor",
          "position": [
            1500,
            120,
            1900
          ],
          "radius": 700
        },
        "onSuccess": "interception"
      },
      "interception": {
        "title": "The cutter refuses the transfer",
        "text": "The cutter declares its intention to seize the shuttle and opens fire. Keep clear of neutral ships. Preserve its hull if you promised Rusk an archive.",
        "enter": [
          {
            "type": "spawn",
            "group": "nightwatch-cutter",
            "systemId": "new_harbor",
            "position": [
              1900,
              140,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Private enforcement cutter Ardent",
                "role": "coercion-cutter",
                "faction": "earth"
              }
            ],
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "wait",
          "seconds": 1
        },
        "onSuccess": "disableCutter",
        "branches": [
          {
            "when": {
              "flag": "nightwatch-choice",
              "equals": "destroy"
            },
            "next": "destroyCutter"
          }
        ]
      },
      "outcome": {
        "title": "What remains of the order?",
        "text": "The pursuit has stopped. Approach Babylon 5’s office with Rusk’s transfer receipt; the surviving archive, if any, will determine how much of his account can be corroborated.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "branches": [
          {
            "when": {
              "flag": "nightwatch-choice",
              "equals": "destroy"
            },
            "next": "burned"
          }
        ],
        "onSuccess": "preserved"
      },
      "preserved": {
        "title": "Rusk puts his own name on the case",
        "text": "Rusk signs a statement admitting he authorized the first inspection. Mara opens the transfer berths to the residents. The residents now have a record to contest rather than another untraceable rumor.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "file",
            "label": "File Rusk’s statement without removing his signature",
            "consequence": "Residents gain a protected berth. Rusk becomes a witness against his own former office; medical supplies at New Harbor are priced 10% below their usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-defected",
                "value": true
              },
              {
                "type": "flag",
                "key": "nightwatch-evidence",
                "value": true
              },
              {
                "type": "flag",
                "key": "clinic-open",
                "value": true
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "medical-supplies",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          }
        ]
      },
      "burned": {
        "title": "A rescue without a record",
        "text": "The residents escape the immediate pursuit, but the cutter’s destruction leaves Rusk’s allegations harder to prove. He still offers testimony with his own signature attached.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "own",
            "label": "Record the rescue and the missing archive",
            "consequence": "Full charter fee, fewer witnesses. Rusk defects, but later accusations cannot rely on a recovered order archive.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-defected",
                "value": true
              },
              {
                "type": "flag",
                "key": "nightwatch-evidence",
                "value": false
              },
              {
                "type": "flag",
                "key": "clinic-open",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 1
              }
            ]
          }
        ]
      },
      "compliance": {
        "title": "File the register at New Harbor",
        "text": "Dock at the Exchange with the resident register. Rusk can still record his objection, but the residents’ names are now in the office demanding their detention.",
        "objective": {
          "type": "deliver",
          "cargo": "clinic-register",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "submitted",
        "onFailure": "exposed"
      },
      "submitted": {
        "title": "An office with no sanctuary",
        "text": "The register is accepted. Mara closes the room rather than lure more residents into a monitored berth. Rusk stays at his desk, shaken by what an ordinary signature has done.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "close",
            "label": "Accept the processing settlement",
            "consequence": "50 cr per pilot, rather than the rescue charter. The clinic closes; medical supplies at New Harbor are priced 20% above their usual rates.",
            "next": "failure",
            "effects": [
              {
                "type": "credits",
                "amount": 50
              },
              {
                "type": "flag",
                "key": "rusk-defected",
                "value": false
              },
              {
                "type": "flag",
                "key": "clinic-open",
                "value": false
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "medical-supplies",
                "multiplier": 1.2
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -3
              }
            ]
          }
        ]
      },
      "exposed": {
        "title": "The transfer never became safe",
        "text": "The interception or register delivery failed. Rusk cannot promise protection for the room. He can only preserve his own account for a later hearing.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Keep Rusk’s account for the next hearing",
            "consequence": "No charter fee. The clinic is unavailable and the next rescue needs another berth.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "clinic-open",
                "value": false
              },
              {
                "type": "flag",
                "key": "nightwatch-evidence",
                "value": false
              }
            ]
          }
        ]
      },
      "disableCutter": {
        "title": "Disable the cutter and preserve its archive",
        "text": "Rusk needs the cutter and its order archive intact. Cease fire once its hull is disabled. Destroying the ship breaks this promise; a living crew and a recoverable archive matter more than a kill.",
        "objective": {
          "type": "disable",
          "group": "nightwatch-cutter"
        },
        "timeout": 300,
        "onSuccess": "outcome",
        "onFailure": "exposed"
      },
      "destroyCutter": {
        "title": "Stop the pursuit by destroying the cutter",
        "text": "You chose to destroy the armed pursuit. The residents gain time at the cost of the cutter’s archive and crew testimony.",
        "objective": {
          "type": "destroy",
          "group": "nightwatch-cutter"
        },
        "timeout": 300,
        "onSuccess": "outcome",
        "onFailure": "exposed"
      }
    }
  },
  {
    "id": "campaign-patients",
    "version": 2,
    "resolutionYear": 2261,
    "kind": "campaign",
    "title": "07 · People, not weapons",
    "contact": {
      "name": "Mara Venn",
      "role": "Civilian medical dispatcher",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Ada, a ward technician, needs recovery equipment for telepath patients at Copper Exchange. A trafficker has sent an armed fighter after their carrier.",
    "stakes": "One hold unit of recovery equipment and an armed interception. 320 cr per pilot; an urgent close-range response pays 60 cr more. Iona’s help may add 30 cr. Assemble your wing before launching the parallel tasks.",
    "requirements": {
      "resolved": [
        "campaign-nightwatch"
      ],
      "minYear": 2260,
      "maxYear": 2260
    },
    "start": "medicine",
    "rewards": {
      "credits": 320,
      "failureCredits": 0
    },
    "nodes": {
      "medicine": {
        "title": "Assemble at Copper Exchange",
        "text": "Carry the ward’s sterile recovery equipment to Copper Exchange. Reach the outer staging lane first. Ada is keeping Open Hand’s patients stable while the wing assembles; the recovery fighter will not arrive until you choose a response. If the shipment is lost on the way, the transfer will fail when launched; it is not replaced.",
        "enter": [
          {
            "type": "cargo",
            "id": "patient-recovery",
            "name": "Sterile neurological recovery equipment",
            "quantity": 1
          }
        ],
        "objective": {
          "type": "travel",
          "systemId": "copper_exchange",
          "position": [
            800,
            160,
            2050
          ],
          "radius": 300
        },
        "onSuccess": "triage"
      },
      "aftermath": {
        "title": "A ward, not an arsenal",
        "text": "With the fighter stopped and the equipment delivered, Ada reports from the surviving Open Hand: “We can keep the treatment running. Tell your crew the patients are more than a manifest.” The ward’s supply agreement will lower Copper Exchange medical-supply prices by 15% when you close the transfer. The wider war is moving toward a confrontation with ancient powers.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "settle",
            "label": "Record Ada’s completed transfer",
            "consequence": "The stated fee settles. Medical supplies at Copper Exchange cost 15% less than their normal price. Open Hand and the equipment are accounted for; the campaign advances to 2261.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "patients-survived",
                "value": true
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "medical-supplies",
                "multiplier": 0.85
              },
              {
                "type": "year",
                "value": 2261
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "An incomplete rescue",
        "text": "The equipment or ward carrier was lost. Ada’s contacts cannot claim that the transfer succeeded. The wider war continues, but these beds will not be counted as filled.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "answer",
            "label": "Record the medical loss",
            "consequence": "No charter fee. Later settlements receive fewer medical allies; time advances to 2261.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "patients-survived",
                "value": false
              },
              {
                "type": "year",
                "value": 2261
              }
            ]
          }
        ]
      },
      "triage": {
        "title": "Ada’s transfer window",
        "text": "Ada says the patients need the equipment, and the trafficker is closing on Open Hand. Assemble your wing before choosing a response. Crew locations show systems, not readiness or proximity; a pilot may launch alone. The guarded window gives more distance. The urgent window pays more, but the fighter starts closer to the ward. If your shipment was lost, the transfer will fail on launch.",
        "enter": [
          {
            "type": "spawn",
            "group": "ward-carrier",
            "systemId": "copper_exchange",
            "position": [
              350,
              60,
              1050
            ],
            "ships": [
              {
                "hullId": "bulk-freighter",
                "name": "Civilian ward carrier Open Hand",
                "role": "medical-ferry"
              }
            ],
            "formation": "loose",
            "hostile": false
          }
        ],
        "failWhen": {
          "groupDestroyed": "ward-carrier"
        },
        "onFailure": "lost",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "guarded",
            "label": "Start the guarded transfer",
            "consequence": "320 cr per pilot on success. Intercept the recovery fighter and deliver the equipment while Open Hand survives.",
            "next": "guarded",
            "effects": [
              {
                "type": "flag",
                "key": "patient-consent",
                "value": "independent"
              }
            ]
          },
          {
            "id": "urgent",
            "label": "Take the urgent transfer · 60 cr more",
            "consequence": "380 cr per pilot on success. The recovery fighter starts closer to Open Hand; stop it before it destroys the ward carrier.",
            "next": "urgent",
            "effects": [
              {
                "type": "credits",
                "amount": 60
              },
              {
                "type": "flag",
                "key": "patient-consent",
                "value": "independent"
              }
            ]
          },
          {
            "id": "iona",
            "label": "Ask Iona to coordinate the guarded transfer",
            "when": {
              "all": [
                {
                  "flag": "iona-alive",
                  "equals": true
                },
                {
                  "flag": "iona-trust",
                  "equals": true
                }
              ]
            },
            "requirement": "Requires Iona to have survived “The passenger’s name” and your assurance that her next decision remains hers.",
            "consequence": "350 cr per pilot on success. Iona coordinates the guarded window; the patients retain the right to refuse later service.",
            "next": "guarded",
            "effects": [
              {
                "type": "flag",
                "key": "patient-consent",
                "value": "voluntary"
              },
              {
                "type": "credits",
                "amount": 30
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          }
        ]
      },
      "guarded": {
        "title": "Deliver supplies and stop the recovery fighter",
        "text": "The ward carrier is under attack. Destroy the marked recovery fighter and deliver the equipment at Copper Exchange Freeport. A wingmate can intercept while the carrier docks; alone, stop the fighter first, then dock. Both tasks must be complete while Open Hand survives.",
        "alert": "Complete the rescue: stop the recovery fighter, deliver the equipment and keep Open Hand alive.",
        "enter": [
          {
            "type": "spawn",
            "group": "ward-reclaimer-guarded",
            "systemId": "copper_exchange",
            "position": [
              1200,
              130,
              1700
            ],
            "ships": [
              {
                "hullId": "sentri",
                "name": "Trafficker recovery fighter",
                "role": "attacker"
              }
            ],
            "hostile": true,
            "attackGroup": "ward-carrier",
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "all",
          "objectives": [
            {
              "type": "deliver",
              "cargo": "patient-recovery",
              "systemId": "copper_exchange",
              "portId": "copper_exchange-port"
            },
            {
              "type": "destroy",
              "group": "ward-reclaimer-guarded"
            }
          ]
        },
        "failWhen": {
          "groupDestroyed": "ward-carrier"
        },
        "onSuccess": "aftermath",
        "onFailure": "lost"
      },
      "urgent": {
        "title": "Deliver supplies and stop the recovery fighter",
        "text": "The ward carrier is under attack. Destroy the marked recovery fighter and deliver the equipment at Copper Exchange Freeport. A wingmate can intercept while the carrier docks; alone, stop the fighter first, then dock. Both tasks must be complete while Open Hand survives.",
        "alert": "Complete the rescue: stop the recovery fighter, deliver the equipment and keep Open Hand alive.",
        "enter": [
          {
            "type": "spawn",
            "group": "ward-reclaimer-urgent",
            "systemId": "copper_exchange",
            "position": [
              750,
              130,
              1350
            ],
            "ships": [
              {
                "hullId": "sentri",
                "name": "Trafficker recovery fighter",
                "role": "attacker"
              }
            ],
            "hostile": true,
            "attackGroup": "ward-carrier",
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "all",
          "objectives": [
            {
              "type": "deliver",
              "cargo": "patient-recovery",
              "systemId": "copper_exchange",
              "portId": "copper_exchange-port"
            },
            {
              "type": "destroy",
              "group": "ward-reclaimer-urgent"
            }
          ]
        },
        "failWhen": {
          "groupDestroyed": "ward-carrier"
        },
        "onSuccess": "aftermath",
        "onFailure": "lost"
      }
    }
  },
  {
    "id": "campaign-giants",
    "version": 2,
    "kind": "campaign",
    "title": "08 · While giants pass",
    "contact": {
      "name": "Ta’Ren",
      "role": "Evacuation organizer",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Ancient war fleets are destroying civilian worlds. A small settlement at Zagros has two outbound transports and one available escort screen. A wealthy patron offers a paid guarantee that leaves some families outside its protection.",
    "stakes": "Difficult convoy defense against three raider fighters. 420 cr per participating pilot. You choose whether success requires one transport or both; any loss remains part of the settlement’s future. On success, each enrolled pilot also receives one drive outfit: Regular 80%, Rare 15%, Unique 5%. Oversize rewards wait for collection at the issuing berth.",
    "requirements": {
      "resolved": [
        "campaign-patients"
      ],
      "minYear": 2261,
      "maxYear": 2261
    },
    "start": "reach",
    "rewards": {
      "credits": 420,
      "failureCredits": 0,
      "rewardFamily": "drive",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      }
    },
    "nodes": {
      "reach": {
        "title": "Reach Zagros before the departure window",
        "text": "The settlement has loaded two civilian ships. Travel to the Zagros rendezvous. Ta’Ren has moved families onto both; there is no empty freighter in this convoy.",
        "objective": {
          "type": "travel",
          "systemId": "zagros",
          "position": [
            450,
            80,
            1050
          ],
          "radius": 700
        },
        "onSuccess": "window"
      },
      "window": {
        "title": "Who gets your protection?",
        "text": "A patron offers a bonus if you accept a limited guarantee and sign away the unprotected families’ claims. Ta’Ren’s niece wants both ships covered: one carries laborers who never had the money to buy passage. You can promise the whole convoy, make an honest limited commitment, or take the patron’s money and terms.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "network",
            "label": "Call in the clinic and refugee network to back both transports",
            "when": {
              "all": [
                {
                  "flag": "clinic-open",
                  "equals": true
                },
                {
                  "flag": "narn-relief-survived",
                  "equals": true
                }
              ]
            },
            "consequence": "Both transports must survive. Families helped in earlier charters jointly underwrite a 60 cr supplement per pilot; the harder promise has real support behind it.",
            "next": "launch",
            "effects": [
              {
                "type": "flag",
                "key": "evacuation-priority",
                "value": "both"
              },
              {
                "type": "credits",
                "amount": 60
              }
            ],
            "requirement": "Requires an open New Harbor clinic and the refugee transport from “The places on the list” to have survived."
          },
          {
            "id": "both",
            "label": "Commit to both transports",
            "consequence": "Both must survive to the jump lane. Full 420 cr fee; the hardest rescue preserves the whole settlement network.",
            "next": "launch",
            "effects": [
              {
                "type": "flag",
                "key": "evacuation-priority",
                "value": "both"
              }
            ]
          },
          {
            "id": "some",
            "label": "Prioritize lives over a promise of complete rescue",
            "consequence": "At least one transport must survive. 320 cr net per pilot. Any loss is recorded openly rather than hidden in a success report.",
            "next": "launch",
            "effects": [
              {
                "type": "credits",
                "amount": -100
              },
              {
                "type": "flag",
                "key": "evacuation-priority",
                "value": "any"
              }
            ]
          },
          {
            "id": "patron",
            "label": "Accept the patron’s narrower guarantee",
            "consequence": "At least one transport must survive; the patron adds 80 cr per pilot. Families on the other ship know whose promise took priority.",
            "next": "launch",
            "effects": [
              {
                "type": "credits",
                "amount": 80
              },
              {
                "type": "flag",
                "key": "evacuation-priority",
                "value": "patron"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          }
        ]
      },
      "launch": {
        "title": "Two transports, one departure window",
        "text": "Raiders are exploiting the evacuation. Split the wing’s fire between their approach lanes while someone stays with the civilian ships. The ancient fleets are beyond this charter; these three fighters are not.",
        "enter": [
          {
            "type": "spawn",
            "group": "zagros-evacuees",
            "systemId": "zagros",
            "position": [
              450,
              80,
              1050
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Settlement transport Common Table",
                "role": "evacuation-ferry"
              },
              {
                "hullId": "cargo",
                "name": "Household transport Bright Door",
                "role": "evacuation-ferry"
              }
            ],
            "route": {
              "destination": [
                75,
                90,
                2750
              ],
              "speed": 50
            },
            "formation": "loose",
            "hostile": false
          },
          {
            "type": "spawn",
            "group": "zagros-raiders",
            "systemId": "zagros",
            "position": [
              1400,
              160,
              1900
            ],
            "ships": [
              {
                "hullId": "frazi",
                "name": "Evacuation-route raider",
                "role": "attacker",
                "count": 3
              }
            ],
            "hostile": true,
            "attackGroup": "zagros-evacuees",
            "formation": "screen"
          }
        ],
        "objective": {
          "type": "wait",
          "seconds": 1
        },
        "branches": [
          {
            "when": {
              "flag": "evacuation-priority",
              "equals": "both"
            },
            "next": "both"
          }
        ],
        "onSuccess": "some"
      },
      "both": {
        "title": "Bring both ships to the lane",
        "text": "Keep both civilian transports alive until they reach the marked departure lane. Losing either breaks this promise, even if the other escapes.",
        "objective": {
          "type": "escort",
          "group": "zagros-evacuees",
          "systemId": "zagros",
          "destination": [
            75,
            90,
            2750
          ],
          "radius": 230,
          "minSurvivors": 2
        },
        "timeout": 300,
        "onSuccess": "reception",
        "onFailure": "loss"
      },
      "some": {
        "title": "Keep an escape route open",
        "text": "At least one civilian transport must reach the jump lane. You may still save both; the lower guarantee is not an instruction to abandon the other ship.",
        "objective": {
          "type": "escort",
          "group": "zagros-evacuees",
          "systemId": "zagros",
          "destination": [
            75,
            90,
            2750
          ],
          "radius": 230,
          "minSurvivors": 1
        },
        "timeout": 300,
        "onSuccess": "reception",
        "onFailure": "loss"
      },
      "reception": {
        "title": "Confirm the reception bond",
        "text": "Return to Babylon 5 and dock to settle the reception bond. The refugee organizers need a name they can call when a booked transport reaches them.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "settlement"
      },
      "settlement": {
        "title": "A table with places left",
        "text": "The local departure promise was met. News later confirms the ancient powers have left the conflict; your work is what remains after their grand speeches. Ta’Ren’s niece begins keeping the new settlement’s accounts.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "settle",
            "label": "Sign for the surviving convoy and its reception",
            "consequence": "The stated charter settlement pays. Preserved relief contacts keep medical supplies at Zagros priced 15% below their usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "zagros-network",
                "value": true
              },
              {
                "type": "price",
                "systemId": "zagros",
                "commodityId": "medical-supplies",
                "multiplier": 0.85
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          }
        ]
      },
      "loss": {
        "title": "The promise and the survivors",
        "text": "The convoy could not meet your survival guarantee. Any ship that escaped still matters, but the settlement refuses an unqualified rescue claim.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Record the failed guarantee and help identify survivors",
            "consequence": "No success fee. The settlement’s relief network is broken; medical supplies at Zagros are priced 20% above their usual rates.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "zagros-network",
                "value": false
              },
              {
                "type": "price",
                "systemId": "zagros",
                "commodityId": "medical-supplies",
                "multiplier": 1.2
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "campaign-witness",
    "version": 2,
    "resolutionYear": 2262,
    "kind": "campaign",
    "title": "09 · The witness against himself",
    "contact": {
      "name": "Tomas Rusk",
      "role": "Former inspector seeking a hearing",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "As Earth’s civil war ends, Rusk is willing to testify about unlawful inspections. His testimony also admits his own complicity. Varo offers a version that would be much easier to publish.",
    "stakes": "360 cr per pilot. Full or protected testimony earns 50 cr more if you preserved the Nightwatch archive. Decide whether the hearing names victims publicly, seals their identities, or circulates Varo’s profitable sanitized account. The liberation of Earth is fixed history; this local hearing is not.",
    "requirements": {
      "resolved": [
        "campaign-giants"
      ],
      "minYear": 2261,
      "maxYear": 2261
    },
    "start": "hearing",
    "rewards": {
      "credits": 360,
      "failureCredits": 0
    },
    "nodes": {
      "hearing": {
        "title": "The line he will not erase",
        "text": "Rusk has reached Babylon 5 on the scheduled passenger service. At the hearing he says, “I signed the first order. If that sentence is missing, the rest is a lie.” Counsel can publish the full record or seal victims’ names. Varo offers a transcript blaming only absent officials.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "full",
            "label": "File the full sworn record on the public docket",
            "consequence": "The hearing can name both perpetrators and victims. Rusk’s own conduct remains in evidence; victims’ names become public. If you preserved the Nightwatch archive, it corroborates this testimony for an additional 50 cr per pilot.",
            "next": "hearingResult",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-testimony",
                "value": "full"
              }
            ]
          },
          {
            "id": "protect",
            "label": "File counsel’s protected-name annex under seal",
            "consequence": "The hearing retains Rusk’s admissions while victims’ identities remain sealed from the public docket. If you preserved the Nightwatch archive, it corroborates this testimony for an additional 50 cr per pilot.",
            "next": "hearingResult",
            "effects": [
              {
                "type": "flag",
                "key": "rusk-testimony",
                "value": "protected"
              }
            ]
          },
          {
            "id": "sanitize",
            "label": "Accept Varo’s sanitized transcript",
            "consequence": "Additional 90 cr per pilot. Victims receive a simpler story, but Rusk’s responsibility and Varo’s favors vanish from it.",
            "next": "hearingResult",
            "effects": [
              {
                "type": "credits",
                "amount": 90
              },
              {
                "type": "flag",
                "key": "rusk-testimony",
                "value": "sanitized"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -3
              }
            ]
          }
        ]
      },
      "hearingResult": {
        "title": "A public promise after the war",
        "text": "The hearing office accepts your chosen record. The new Interstellar Alliance offers a different political future, but a hearing still depends on what its witnesses were allowed to say. Rusk reads the version you filed before deciding whether to sign it.",
        "objective": {
          "type": "wait",
          "seconds": 1
        },
        "branches": [
          {
            "when": {
              "flag": "rusk-testimony",
              "equals": "sanitized"
            },
            "next": "unsigned"
          },
          {
            "when": {
              "flag": "nightwatch-evidence",
              "equals": true
            },
            "next": "corroborated"
          }
        ],
        "onSuccess": "honest"
      },
      "unsigned": {
        "title": "“That is not my testimony”",
        "text": "Rusk refuses to sign the sanitized transcript. Varo pays the supplement anyway: it has already circulated as an anonymous account. The hearing proceeds with less trustworthy evidence.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "accept",
            "label": "Accept responsibility for the circulated transcript",
            "consequence": "The paid account stands; Rusk’s trust does not. The campaign moves to 2262 with the public record compromised.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "hearing-honest",
                "value": false
              },
              {
                "type": "year",
                "value": 2262
              }
            ]
          }
        ]
      },
      "honest": {
        "title": "A record Rusk can sign",
        "text": "Rusk reads the protected or public record you filed. His admission is still there, and he signs it beside the names of the officials who gave the orders.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "publish",
            "label": "Leave the sworn record intact for the hearing",
            "consequence": "The hearing preserves admissions and surviving source records. Rusk’s honesty earns civilian trust; the campaign moves to 2262.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "hearing-honest",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              },
              {
                "type": "year",
                "value": 2262
              }
            ]
          }
        ]
      },
      "corroborated": {
        "title": "The archive beside his name",
        "text": "The preserved Nightwatch archive corroborates Rusk’s admission. He reads the sworn record, then signs beside the evidence of his own part in the orders.",
        "enter": [
          {
            "type": "credits",
            "amount": 50
          },
          {
            "type": "flag",
            "key": "hearing-honest",
            "value": true
          },
          {
            "type": "flag",
            "key": "hearing-corroborated",
            "value": true
          },
          {
            "type": "reputation",
            "faction": "civilian",
            "amount": 4
          },
          {
            "type": "year",
            "value": 2262
          }
        ],
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "close",
            "label": "Close the corroborated hearing",
            "consequence": "The archive adds 50 cr per pilot to the hearing fee. Rusk’s admission and its corroboration remain on record; the campaign moves to 2262.",
            "next": "success"
          }
        ]
      }
    }
  },
  {
    "id": "campaign-peace",
    "version": 4,
    "kind": "campaign",
    "title": "10 · What peace costs",
    "contact": {
      "name": "Mara Venn",
      "role": "Alliance relief liaison",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "A forged shipping record accuses Varo’s house of a raid on a Narn relief carrier. Ta’Ren’s niece wants retaliation. The damaged carrier’s surviving crew can contradict the ledger—if they reach a hearing alive.",
    "stakes": "Late campaign combat. Disable a false-flag courier, then protect a damaged relief carrier from two fighters. 650 cr per pilot. Evidence, living witnesses and past relationships shape the local settlement amid the Centauri crisis. On success, each enrolled pilot also receives one auxiliary outfit: Regular 80%, Rare 15%, Unique 5%. Oversize rewards wait for collection at the issuing berth.",
    "requirements": {
      "resolved": [
        "campaign-witness"
      ],
      "minYear": 2262
    },
    "start": "accounts",
    "rewards": {
      "credits": 650,
      "failureCredits": 0,
      "rewardFamily": "auxiliary",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      }
    },
    "nodes": {
      "accounts": {
        "title": "Three accounts of the same raid",
        "text": "Mara brings three claims: a registry naming Varo’s house, Ta’Ren’s niece describing Centauri markings, and a crew message reporting unfamiliar orders. Varo denies the raid but admits buying dubious shipping identities. A courier carrying the forged registry is fleeing Copper Exchange. His denial alone is not proof of innocence.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "witnesses",
            "label": "Keep the retaliation on hold and recover living evidence",
            "consequence": "Intercept the courier without destroying it, then protect the damaged carrier. Neither a registry nor a single faction’s account will settle guilt by itself.",
            "next": "intercept"
          },
          {
            "id": "publish",
            "label": "Publish the unverified accusation now",
            "consequence": "The relief network takes reprisals before the crew can speak. No charter fee; Varo’s dependence on false registries remains unexamined. Preserved food at Copper Exchange is priced 20% above its usual rates.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "reprisal"
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "preserved-food",
                "multiplier": 1.2
              },
              {
                "type": "reputation",
                "faction": "centauri",
                "amount": -4
              }
            ]
          }
        ]
      },
      "intercept": {
        "title": "Intercept the false-flag courier",
        "text": "Travel to Copper Exchange’s outer shipping lane. The courier has been firing on the damaged relief carrier and is now trying to destroy the record of its own orders.",
        "objective": {
          "type": "travel",
          "systemId": "copper_exchange",
          "position": [
            1800,
            120,
            2100
          ],
          "radius": 650
        },
        "onSuccess": "disable"
      },
      "disable": {
        "title": "Disable the courier; preserve its record",
        "text": "The courier is hostile. Cease fire when its hull fails and it becomes disabled. Destroying it loses the best way to distinguish an actual house order from a purchased identity.",
        "enter": [
          {
            "type": "spawn",
            "group": "false-flag-courier",
            "systemId": "copper_exchange",
            "position": [
              2200,
              120,
              2350
            ],
            "ships": [
              {
                "hullId": "vorchan",
                "name": "False-flag courier Writ of Ash",
                "role": "evidence-courier",
                "faction": "outlaw"
              }
            ],
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "disable",
          "group": "false-flag-courier"
        },
        "timeout": 360,
        "onSuccess": "protect",
        "onFailure": "evidenceLost"
      },
      "protect": {
        "title": "Let the survivors speak",
        "text": "The surviving record contradicts the registry’s supposed issuer. That does not answer every question about Varo’s business. The damaged relief carrier is making for Copper Exchange with the people who saw the raid. Two pursuers are approaching from the outer lane. Intercept them and keep the carrier alive.",
        "enter": [
          {
            "type": "spawn",
            "group": "peace-witnesses",
            "systemId": "copper_exchange",
            "position": [
              1000,
              80,
              2100
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Damaged relief carrier Common Ground",
                "role": "witness-ferry"
              }
            ],
            "route": {
              "destination": [
                -150,
                80,
                1100
              ],
              "speed": 38
            },
            "formation": "loose",
            "hostile": false
          },
          {
            "type": "spawn",
            "group": "witness-silencers",
            "systemId": "copper_exchange",
            "position": [
              2800,
              160,
              2700
            ],
            "ships": [
              {
                "hullId": "sentri",
                "name": "Unmarked witness silencer",
                "role": "attacker",
                "count": 2
              }
            ],
            "hostile": true,
            "attackGroup": "peace-witnesses",
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "escort",
          "group": "peace-witnesses",
          "systemId": "copper_exchange",
          "destination": [
            -150,
            80,
            1100
          ],
          "radius": 240,
          "minSurvivors": 1
        },
        "timeout": 300,
        "onSuccess": "hearing",
        "onFailure": "witnessLost",
        "alert": "Protect the witness carrier until it reaches safety. Your wing can intercept its pursuers."
      },
      "hearing": {
        "title": "Return to the first berth",
        "text": "Dock at Babylon 5 for the relief-network hearing. Mara has reserved the same desk where your first loading charter began. Ta’Ren’s niece has held her retaliation order; Varo has run out of ways to avoid answering questions.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "settle"
      },
      "settle": {
        "title": "A peace built out of particulars",
        "text": "The survivors distinguish the raiders from the house named in the forged ledger. Varo admits his purchased identities made the deception possible. The niece asks for restitution; the dockworkers ask that it reach families rather than another patron’s account.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "open",
            "label": "Publish the evidence and bind Varo to independent restitution",
            "consequence": "Full fee. Public evidence limits local reprisals; preserved food at Copper Exchange is priced 15% below its usual rates. A Ranger sponsor endorses your commission: claim the White Star once at Minbar’s shipyard. The same personal Ranger endorsement authorizes advanced Minbari purchases, including Nial, at Minbar; it does not waive their price.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "accountable"
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "preserved-food",
                "multiplier": 0.85
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 5
              },
              {
                "type": "reputation",
                "faction": "ranger",
                "amount": 5
              }
            ]
          },
          {
            "id": "private",
            "label": "Seal family names and broker a witnessed private settlement",
            "consequence": "Full fee. Witnesses keep privacy and families receive relief, but the public record remains incomplete. Preserved food at Copper Exchange is priced 10% below its usual rates; a Ranger sponsor endorses a one-time White Star commission claim at Minbar’s shipyard. The same personal Ranger endorsement authorizes advanced Minbari purchases, including Nial, at Minbar; it does not waive their price.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "protected"
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "preserved-food",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              },
              {
                "type": "reputation",
                "faction": "ranger",
                "amount": 4
              }
            ]
          },
          {
            "id": "sell",
            "label": "Sell the unredacted record to Varo",
            "consequence": "Additional 180 cr per pilot. He can purchase silence, and the families lose independent leverage. No Alliance commission recognition.",
            "next": "success",
            "effects": [
              {
                "type": "credits",
                "amount": 180
              },
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "bought"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -5
              }
            ]
          }
        ]
      },
      "evidenceLost": {
        "title": "An accusation without its counter-record",
        "text": "The courier’s archive could not be preserved. The niece refuses to call an unverified accusation a verdict, but she cannot persuade every angry family. Varo’s denial remains only a denial.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "hold",
            "label": "Publicly acknowledge the missing evidence",
            "consequence": "No charter fee or commission recognition. The unresolved raid strains the relief route; preserved food at Copper Exchange is priced 10% above its usual rates.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "unproven"
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "preserved-food",
                "multiplier": 1.1
              }
            ]
          }
        ]
      },
      "witnessLost": {
        "title": "The people behind the record",
        "text": "The relief carrier was lost. You have a registry contradiction, but the people whose lives the hearing was supposed to protect will not be there to speak.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "mourn",
            "label": "Publish the limited record and the names lost",
            "consequence": "No charter fee or commission recognition. The hearing records a failed rescue rather than granting a victory on paperwork alone.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "peace-outcome",
                "value": "witnesses-lost"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "techno-mage-promise",
    "version": 2,
    "kind": "arc",
    "title": "A magician’s ordinary promise",
    "contact": {
      "name": "Edda Pell",
      "role": "Water-plant mechanic",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "A visiting technomage impressed Edda’s children and promised their failing water plant would last. He has left; the pump has not stopped failing.",
    "stakes": "One cargo hold unit. No planned combat. 105 cr per participating pilot. An honest repair credits the crew; a convincing spectacle can earn more while obscuring their work.",
    "requirements": {
      "minYear": 2258
    },
    "start": "promise",
    "rewards": {
      "credits": 105,
      "failureCredits": 0
    },
    "nodes": {
      "promise": {
        "title": "The trick, after the audience has gone",
        "text": "Edda keeps a little paper flame on her workbench, a souvenir of the mage’s visit. “The children think he fixed everything. I only need clean water by morning.” A replacement controller is waiting at Babylon 5.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "parts"
      },
      "parts": {
        "title": "Carry something ordinary that works",
        "text": "The supplier releases a standard controller under the visitor’s old repair bond. Take it back to New Harbor Exchange for Edda’s crew. The controller occupies one hold unit.",
        "enter": [
          {
            "type": "cargo",
            "id": "mage-water-controller",
            "name": "Water-plant replacement controller",
            "quantity": 1
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "mage-water-controller",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "credit",
        "onFailure": "lost"
      },
      "credit": {
        "title": "What will the children be told?",
        "text": "The plant works because Edda and her crew install the replacement. A publicist offers extra money for a story about the absent mage’s continuing miracles. Edda asks whether ordinary people are allowed any credit.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "ordinary",
            "label": "Credit Edda’s crew and the visitor’s repair bond",
            "consequence": "Full charter fee. Clean water keeps preserved food at New Harbor priced 5% below its usual rates, and Edda trusts you with the mage’s unfinished obligations.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mage-promise",
                "value": "honest"
              },
              {
                "type": "price",
                "systemId": "new_harbor",
                "commodityId": "preserved-food",
                "multiplier": 0.95
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          },
          {
            "id": "miracle",
            "label": "Sell the publicist a miracle story",
            "consequence": "40 cr extra per pilot. The controller still works, but Edda distrusts the story used to sell it.",
            "next": "success",
            "effects": [
              {
                "type": "credits",
                "amount": 40
              },
              {
                "type": "flag",
                "key": "mage-promise",
                "value": "spectacle"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -1
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "The plant needs a mechanic, not a legend",
        "text": "The controller did not arrive. Edda schedules another repair and stops repeating the visitor’s guarantee.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "truth",
            "label": "Tell Edda the shipment was lost",
            "consequence": "No charter fee. Her next request begins with a broken promise, not a miraculous recovery.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "mage-promise",
                "value": "broken"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "techno-mage-audience",
    "version": 2,
    "kind": "arc",
    "title": "The price of an audience",
    "contact": {
      "name": "Edda Pell",
      "role": "Unwilling keeper of a forwarding address",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "A broker has traced the technomage’s repair bond to Edda. He wants a forwarding address, and her workshop is paying for his attention.",
    "stakes": "One fighter may attack the forwarding courier. 170 cr per pilot. Recover a courier’s freedom by disabling the stalker, or sell a limited forwarding receipt and surrender the network’s trust.",
    "requirements": {
      "resolved": [
        "techno-mage-promise"
      ],
      "minYear": 2259
    },
    "start": "terms",
    "rewards": {
      "credits": 170,
      "failureCredits": 0
    },
    "nodes": {
      "terms": {
        "title": "An audience is not an entitlement",
        "text": "A broker calls Edda’s gratitude a business asset. She will send one request for an audience, but refuses to give him other families’ addresses. His armed subcontractor is following the messenger outside the port.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "protect",
            "label": "Protect the forwarding courier and stop its armed stalker",
            "consequence": "Disable the hostile subcontractor. The courier carries a single voluntary invitation, not a map to the mages.",
            "next": "reach",
            "effects": [
              {
                "type": "flag",
                "key": "mage-audience",
                "value": "consent"
              }
            ]
          },
          {
            "id": "sell",
            "label": "Sell the broker the forwarding receipt",
            "consequence": "90 cr settlement per pilot instead of the protection fee. No combat; the broker learns which ordinary families are connected to the bond.",
            "next": "sale",
            "effects": [
              {
                "type": "cargo",
                "id": "mage-forwarding",
                "name": "Technomage bond forwarding receipt",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "mage-audience",
                "value": "sold"
              }
            ]
          }
        ]
      },
      "reach": {
        "title": "Meet the messenger’s departure lane",
        "text": "Fly to New Harbor’s marked outer lane. Edda’s messenger has held short of the gate rather than lead its stalker to another family.",
        "objective": {
          "type": "travel",
          "systemId": "new_harbor",
          "position": [
            1600,
            120,
            2100
          ],
          "radius": 600
        },
        "onSuccess": "disable"
      },
      "disable": {
        "title": "Disarm the subcontractor",
        "text": "The subcontractor opens fire when you refuse its demand. Disable the fighter to stop the threat without turning a demand for an audience into a killing.",
        "enter": [
          {
            "type": "spawn",
            "group": "audience-stalker",
            "systemId": "new_harbor",
            "position": [
              2000,
              150,
              2300
            ],
            "ships": [
              {
                "hullId": "sentri",
                "name": "Audience broker’s armed stalker",
                "role": "attacker"
              }
            ],
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "disable",
          "group": "audience-stalker"
        },
        "timeout": 240,
        "onSuccess": "reply",
        "onFailure": "lost"
      },
      "reply": {
        "title": "Leave the invitation with Edda",
        "text": "Dock at the Exchange. The courier confirms it can send a request without revealing its other deliveries. Edda will wait for an answer rather than sell a certainty she cannot offer.",
        "objective": {
          "type": "dock",
          "systemId": "new_harbor",
          "portId": "harbor"
        },
        "onSuccess": "success"
      },
      "sale": {
        "title": "Deliver the forwarding receipt",
        "text": "Take the receipt to the broker’s drop at Copper Exchange. Edda has warned the named families that their connection has been sold; this document contains no haven coordinates.",
        "objective": {
          "type": "deliver",
          "cargo": "mage-forwarding",
          "systemId": "copper_exchange",
          "portId": "copper_exchange-port"
        },
        "onSuccess": "sold",
        "onFailure": "lost"
      },
      "sold": {
        "title": "A door that closes for you",
        "text": "The broker pays, but the network will no longer carry your private messages without an independent sponsor.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "settle",
            "label": "Accept the receipt sale settlement",
            "consequence": "90 cr per pilot. The forwarding network withholds its independent-tenancy reference; Edda’s next request offers other housing terms.",
            "next": "failure",
            "effects": [
              {
                "type": "credits",
                "amount": 90
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "No safe forwarding route",
        "text": "The stalker was not safely disarmed, or the sold receipt never arrived. Edda warns her contacts to use another route.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Tell Edda the route is compromised",
            "consequence": "No charter fee. Her later request remains available, but there is no earned promise of an audience.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "mage-audience",
                "value": "compromised"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "techno-mage-exodus",
    "version": 2,
    "kind": "arc",
    "title": "Those who could not follow",
    "contact": {
      "name": "Edda Pell",
      "role": "Family sponsor",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "The technomages’ departure has left a bonded workshop family without the employer who promised to move them. Edda wants to give them a real home before another patron buys their contract.",
    "stakes": "One civilian ferry departure, no planned combat. 180 cr per pilot. Independent placement costs the choosing pilot 45 cr up front; a publicly disclosed temporary bond is the cost-free alternative.",
    "requirements": {
      "resolved": [
        "techno-mage-audience"
      ],
      "minYear": 2259
    },
    "start": "home",
    "rewards": {
      "credits": 180,
      "failureCredits": 0
    },
    "nodes": {
      "home": {
        "title": "A departure is not an invitation",
        "text": "The family never belonged to the mages, but believed they would be taken along. A local employer offers six months of work and housing under a bond. Edda can also purchase an independent tenancy. Nobody promises a secret haven berth.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "reference",
            "label": "Ask the protected forwarding network to underwrite an independent tenancy",
            "when": {
              "all": [
                {
                  "flag": "mage-audience",
                  "equals": "consent"
                },
                {
                  "flag": "mage-promise",
                  "equals": "honest"
                },
                {
                  "completed": "techno-mage-audience"
                }
              ]
            },
            "consequence": "No up-front cost. Edda’s crew and the protected messenger vouch for the family; the independent tenancy does not need a new patron’s bond.",
            "next": "meet",
            "effects": [
              {
                "type": "flag",
                "key": "mage-family-home",
                "value": "independent"
              }
            ],
            "requirement": "Requires successfully protecting the forwarding courier in “The price of an audience” and crediting Edda’s crew in “A magician’s ordinary promise”."
          },
          {
            "id": "tenancy",
            "label": "Pay 45 cr for an independent tenancy",
            "consequence": "You pay 45 cr now. The family keeps the right to leave; the whole wing can earn the 180 cr escort fee.",
            "next": "meet",
            "effects": [
              {
                "type": "credits",
                "amount": -45,
                "timing": "immediate",
                "scope": "actor"
              },
              {
                "type": "flag",
                "key": "mage-family-home",
                "value": "independent"
              }
            ]
          },
          {
            "id": "bond",
            "label": "Explain the temporary bond and let the family decide",
            "consequence": "No up-front cost. They accept six months of work with an explicit end date and independent witness; Edda will check the employer’s performance.",
            "next": "meet",
            "effects": [
              {
                "type": "flag",
                "key": "mage-family-home",
                "value": "witnessed-bond"
              }
            ]
          }
        ]
      },
      "meet": {
        "title": "Meet the family’s booked departure",
        "text": "Travel to the New Harbor rendezvous. Their household is aboard an ordinary passenger ferry; the children have brought Edda’s little paper flame.",
        "objective": {
          "type": "travel",
          "systemId": "new_harbor",
          "position": [
            500,
            70,
            1200
          ],
          "radius": 600
        },
        "onSuccess": "departure"
      },
      "departure": {
        "title": "Give the family a clear departure",
        "text": "Escort the ferry to its jump lane. The captain has a booked civilian route and will not sell a speculative chance of following the mages.",
        "enter": [
          {
            "type": "spawn",
            "group": "mage-family-ferry",
            "systemId": "new_harbor",
            "position": [
              500,
              70,
              1200
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Workshop family’s passenger ferry",
                "role": "passenger-ferry"
              }
            ],
            "route": {
              "destination": [
                0,
                70,
                2750
              ],
              "speed": 55
            },
            "hostile": false,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "escort",
          "group": "mage-family-ferry",
          "systemId": "new_harbor",
          "destination": [
            0,
            70,
            2750
          ],
          "radius": 200,
          "minSurvivors": 1
        },
        "timeout": 220,
        "onSuccess": "confirm",
        "onFailure": "lost"
      },
      "confirm": {
        "title": "Receive the family’s first message",
        "text": "Dock at Babylon 5, their booked destination, to collect the reception receipt. Their message is about keys and school places rather than magic.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "settle"
      },
      "settle": {
        "title": "An ordinary home is enough",
        "text": "The family has a receiving address and a person who witnessed the terms. Edda keeps a copy of the contract so the next promise can be checked.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "close",
            "label": "Give Edda the reception receipt",
            "consequence": "180 cr per pilot. The family survives and becomes an independent reference for a final request.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mage-family-safe",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "The family’s empty receiving berth",
        "text": "The ferry was lost before its safe departure. The receiving office cannot confirm a homecoming.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "report",
            "label": "Send Edda an honest loss report",
            "consequence": "No escort fee; any tenancy payment remains spent. The family cannot appear as rescued witnesses later.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "mage-family-safe",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "techno-mage-kindness",
    "version": 2,
    "kind": "arc",
    "title": "A kindness without an audience",
    "contact": {
      "name": "Edda Pell",
      "role": "Keeper of an unanswered letter",
      "systemId": "new_harbor",
      "portId": "harbor"
    },
    "premise": "A message attributed to the absent mage asks for help for someone who cannot repay it. It asks for no pilgrimage, spectacle or promise of power.",
    "stakes": "One hold unit. 210 cr per pilot for the repair delivery. Successful repair keeps Farpoint Relay’s machine spares priced 10% below their usual rates. Selling the letter instead pays 120 cr per pilot and leaves the repair undone, with no outfit reward. No ancient technology or guaranteed mage audience is offered. On successful repair, each enrolled pilot also receives one reactor outfit: Regular 80%, Rare 15%, Unique 5%. If outfit storage is full, collect it at New Harbor Exchange.",
    "requirements": {
      "resolved": [
        "techno-mage-exodus"
      ],
      "minYear": 2259
    },
    "start": "letter",
    "rewards": {
      "credits": 210,
      "failureCredits": 0,
      "rewardFamily": "reactor",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      }
    },
    "nodes": {
      "letter": {
        "title": "No invitation, only a request",
        "text": "The letter describes an elderly technician at Farpoint whose heating loop is failing. Edda cannot prove the author is the mage. The need can be verified without proving the signature. A collector offers 120 cr for the untouched letter.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "help",
            "label": "Carry the replacement heating loop to Farpoint",
            "consequence": "Reserve one hold unit. Edda’s repair bond funds the part and the charter; nobody must believe in the letter to benefit from the repair.",
            "next": "repair",
            "effects": [
              {
                "type": "cargo",
                "id": "mage-heating-loop",
                "name": "Domestic heating-loop replacement",
                "quantity": 1
              }
            ]
          },
          {
            "id": "sell",
            "label": "Sell the attributed letter to the collector",
            "consequence": "120 cr per pilot instead of the charter. The repair remains Edda’s problem, and no special audience follows.",
            "next": "failure",
            "effects": [
              {
                "type": "credits",
                "amount": 120
              },
              {
                "type": "flag",
                "key": "mage-last-kindness",
                "value": "sold"
              }
            ]
          }
        ]
      },
      "repair": {
        "title": "Deliver the part at Farpoint Relay",
        "text": "Take the heating loop to Farpoint Relay’s receiving berth. The technician needs something that works, not a demonstration of the mage’s continuing reach.",
        "objective": {
          "type": "deliver",
          "cargo": "mage-heating-loop",
          "systemId": "farpoint_relay",
          "portId": "farpoint_relay-port"
        },
        "onSuccess": "reply",
        "onFailure": "lost"
      },
      "reply": {
        "title": "A reply in a mechanic’s handwriting",
        "text": "The technician sends a thank-you note to Edda, naming every installer. There is no new coordinate hidden in it. Edda asks whether you want your name left on the public maintenance record.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "family",
            "label": "Let the safely rehoused workshop family co-sign the repair receipt",
            "when": {
              "flag": "mage-family-safe",
              "equals": true
            },
            "consequence": "The family you helped has joined the repair cooperative. Full fee plus 30 cr per pilot; machine spares at Farpoint Relay are priced 10% below their usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mage-last-kindness",
                "value": "shared"
              },
              {
                "type": "credits",
                "amount": 30
              },
              {
                "type": "price",
                "systemId": "farpoint_relay",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ],
            "requirement": "Requires the workshop family to have reached its new home in “Those who could not follow”."
          },
          {
            "id": "quiet",
            "label": "Let the maintenance crew take the credit",
            "consequence": "Full charter fee. Machine spares at Farpoint Relay are priced 10% below their usual rates; the mage network, if it exists, owes no purchased favor.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mage-last-kindness",
                "value": "quiet"
              },
              {
                "type": "price",
                "systemId": "farpoint_relay",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          },
          {
            "id": "named",
            "label": "Keep your name on an honest maintenance record",
            "consequence": "Full charter fee. Machine spares at Farpoint Relay are priced 10% below their usual rates. Acknowledgment need not become a miracle story.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "mage-last-kindness",
                "value": "named"
              },
              {
                "type": "price",
                "systemId": "farpoint_relay",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "The request remains ordinary",
        "text": "The replacement was lost. Edda sends another mechanic rather than explaining the failure as a mysterious test.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "answer",
            "label": "Return the unfulfilled repair note",
            "consequence": "No charter fee. The arc ends with an unfinished kindness, not a hidden technology reward.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "mage-last-kindness",
                "value": "unfulfilled"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "telepath-terms",
    "version": 1,
    "kind": "arc",
    "title": "Terms of treatment",
    "contact": {
      "name": "Nella Orr",
      "role": "Adult telepath seeking medical counsel",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Nella has a legal suppressant prescription but no independent explanation of its risks. Her employer will renew her berth only if she signs a broad medical release.",
    "stakes": "One hold unit of medical records. No planned combat. 110 cr per pilot. The appointment can preserve privacy, negotiate limited disclosure or protect employment through a broader release.",
    "requirements": {
      "minYear": 2258
    },
    "start": "appointment",
    "rewards": {
      "credits": 110,
      "failureCredits": 0
    },
    "nodes": {
      "appointment": {
        "title": "Read before signing",
        "text": "Nella wants the choice to remain hers even if she keeps taking suppressants. Her counselor at Copper Exchange needs an authenticated treatment record, and Nella has authorized you to carry that record only. She travels on her own booked passenger service.",
        "enter": [
          {
            "type": "cargo",
            "id": "nella-record",
            "name": "Nella’s sealed treatment record",
            "quantity": 1
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "nella-record",
          "systemId": "copper_exchange",
          "portId": "copper_exchange-port"
        },
        "onSuccess": "release",
        "onFailure": "lost"
      },
      "release": {
        "title": "A bed, a job, and a signature",
        "text": "The counselor explains that the employer’s release includes associates and private conversations. Nella wants to keep her berth without becoming a source on everyone she knows. She asks you to witness the limits she writes.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "limited",
            "label": "Witness a limited fitness-for-work release",
            "consequence": "The employer learns only the fitness determination. Nella retains independent counsel and a guarded working relationship.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "nella-release",
                "value": "limited"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          },
          {
            "id": "private",
            "label": "Support refusal and help her seek another berth",
            "consequence": "Nella loses the current employment offer but keeps privacy. An independent network knows she asked for work rather than a weapon assignment.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "nella-release",
                "value": "private"
              },
              {
                "type": "flag",
                "key": "telepath-network-trust",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          },
          {
            "id": "full",
            "label": "Witness her acceptance of the full release",
            "consequence": "Nella keeps the job under supervision. The choice is recorded openly; her contacts become more cautious around this berth.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "nella-release",
                "value": "full"
              },
              {
                "type": "flag",
                "key": "telepath-network-trust",
                "value": false
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "Counsel without the missing file",
        "text": "The record did not arrive. Nella can still see the counselor, but no independent reviewer can certify what the missing medical history says.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "tell",
            "label": "Warn Nella that her record was lost",
            "consequence": "No charter fee. Her later request remains possible; you have earned no privacy network’s trust.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "nella-release",
                "value": "unreviewed"
              },
              {
                "type": "flag",
                "key": "telepath-network-trust",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "telepath-door",
    "version": 2,
    "kind": "arc",
    "title": "One missing person",
    "contact": {
      "name": "Nella Orr",
      "role": "Volunteer message clerk",
      "systemId": "copper_exchange",
      "portId": "copper_exchange-port"
    },
    "premise": "Sera has missed two shifts. Her chosen contact can answer a welfare inquiry, but an armed employer’s retriever is blocking her right to leave. Nella wants an answer without surrendering the whole network.",
    "stakes": "One hold unit of correspondence. 180 cr per pilot for an agreed extraction; an inquiry ending without escort pays 80 cr. Confidential delivery risks detection. The extraction requires disabling one armed retriever and protecting Sera’s actual passenger ferry; a ferry loss is recorded as a loss.",
    "requirements": {
      "resolved": [
        "telepath-terms"
      ],
      "minYear": 2259
    },
    "start": "scope",
    "rewards": {
      "credits": 180,
      "failureCredits": 0
    },
    "nodes": {
      "scope": {
        "title": "A person, or a list?",
        "text": "Nella’s friend Sera has missed two shifts. The coordinator calls every refusal to disclose suspicious. Nella has one address Sera chose as a point of contact. You can ask there without turning a search into a register of telepaths.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "individual",
            "label": "Send a lawful inquiry to Sera’s chosen contact",
            "consequence": "Carry one identified inquiry to Wayfarer. No smuggling requirement; the answer may be limited to whether she wants contact.",
            "next": "inquiry",
            "effects": [
              {
                "type": "cargo",
                "id": "sera-message",
                "name": "Individual welfare inquiry for Sera",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "telepath-search",
                "value": "individual"
              }
            ]
          },
          {
            "id": "private",
            "label": "Carry Nella’s confidential reply channel",
            "consequence": "Deliver an unregistered packet undetected. Sera can reply without giving the coordinator a forwarding address.",
            "next": "quiet",
            "effects": [
              {
                "type": "cargo",
                "id": "sera-message",
                "name": "Confidential reply-channel packet",
                "quantity": 1,
                "contraband": true,
                "inspection": "patrol"
              },
              {
                "type": "flag",
                "key": "telepath-search",
                "value": "confidential"
              }
            ]
          },
          {
            "id": "list",
            "label": "Give the coordinator the full contact ledger",
            "consequence": "A 60 cr supplement per pilot buys an easier search. The ledger’s other names lose their privacy; the network withdraws trust.",
            "next": "inquiry",
            "effects": [
              {
                "type": "cargo",
                "id": "sera-message",
                "name": "Complete relief contact ledger",
                "quantity": 1
              },
              {
                "type": "credits",
                "amount": 60
              },
              {
                "type": "flag",
                "key": "telepath-search",
                "value": "ledger"
              },
              {
                "type": "flag",
                "key": "telepath-network-trust",
                "value": false
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -3
              }
            ]
          }
        ]
      },
      "inquiry": {
        "title": "Bring the inquiry to Wayfarer",
        "text": "Dock at Wayfarer Anchor with the packet. The receiving clerk has authority to contact Sera, not authority to decide whether she must return.",
        "objective": {
          "type": "deliver",
          "cargo": "sera-message",
          "systemId": "wayfarer",
          "portId": "wayfarer-port"
        },
        "onSuccess": "answer",
        "onFailure": "lost"
      },
      "quiet": {
        "title": "Deliver the private channel undetected",
        "text": "Reach Wayfarer Anchor without the unregistered packet being detected by customs. Nella has accepted that losing the channel is a real possibility. A marked mobile customs inspector covers the direct arrival lane. Stay more than 420 m from that ship with the undeclared shipment; take a wider route to the berth.",
        "objective": {
          "type": "smuggle",
          "cargo": "sera-message",
          "systemId": "wayfarer",
          "portId": "wayfarer-port",
          "mustAvoidDetection": true,
          "detectorGroup": "reply-customs",
          "detectionRadius": 420
        },
        "onSuccess": "answer",
        "onFailure": "lost",
        "enter": [
          {
            "type": "spawn",
            "group": "reply-customs",
            "systemId": "wayfarer",
            "position": [
              200,
              80,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Wayfarer forwarding-lane inspector",
                "role": "customs-checkpoint",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ]
      },
      "answer": {
        "title": "Alive, and asking for a way out",
        "text": "Sera answers through the contact she chose: she has left an unsafe employer and wants to take a booked ferry away. A private armed retriever claims her departure breaches a labor agreement and has threatened the ferry captain. Sera asks for protection, not a forced return to Nella. If you decline the extraction, she will remain inside the neutral port while seeking another route.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "help",
            "label": "Protect Sera’s chosen departure",
            "consequence": "Disable the armed retriever before it can seize the ferry, then escort the actual passenger vessel to the gate lane. Success pays the 180 cr extraction fee; failure cannot be called a rescue.",
            "next": "extractionRendezvous"
          },
          {
            "id": "stay",
            "label": "Respect her decision to wait at the neutral port",
            "consequence": "The inquiry pays 80 cr per enrolled pilot. Sera remains at the port seeking another departure; you have not rescued or transported her.",
            "next": "success",
            "effects": [
              {
                "type": "credits",
                "amount": -100
              },
              {
                "type": "flag",
                "key": "sera-status",
                "value": "waiting"
              },
              {
                "type": "flag",
                "key": "sera-safe",
                "value": false
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "Silence is not consent",
        "text": "The inquiry was lost or detected. Nobody can infer from a missing answer that Sera wants to be detained or returned.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "limit",
            "label": "Tell Nella the inquiry did not produce an answer",
            "consequence": "No fee. Sera’s status stays unknown; later stories will not claim this search rescued her.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "sera-safe",
                "value": false
              },
              {
                "type": "flag",
                "key": "sera-status",
                "value": "unknown"
              }
            ]
          }
        ]
      },
      "extractionRendezvous": {
        "title": "Meet the ferry’s departure lane",
        "text": "Fly to the marked Wayfarer rendezvous. The ferry captain will not leave the protected approach until the armed retriever is disarmed. Sera has approved this departure under her own name.",
        "objective": {
          "type": "travel",
          "systemId": "wayfarer",
          "position": [
            1700,
            100,
            1800
          ],
          "radius": 600
        },
        "onSuccess": "disarmRetriever"
      },
      "disarmRetriever": {
        "title": "Disable the armed retriever",
        "text": "The private retriever has opened fire after refusing the neutral custody order. Disable it without destroying its crew or contract archive. A threatened labor claim does not justify taking Sera prisoner.",
        "enter": [
          {
            "type": "spawn",
            "group": "sera-retriever",
            "systemId": "wayfarer",
            "position": [
              2000,
              120,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Employer’s armed departure retriever",
                "role": "coercion-cutter"
              }
            ],
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "disable",
          "group": "sera-retriever"
        },
        "timeout": 260,
        "onSuccess": "extract",
        "onFailure": "extractionBlocked"
      },
      "extract": {
        "title": "Protect the departure Sera chose",
        "text": "Sera is aboard the booked ferry, and its captain now has a clear departure. Escort it to the marked jump lane. Nella will receive Sera’s authorized message; nobody receives a passenger as property.",
        "enter": [
          {
            "type": "spawn",
            "group": "sera-passenger-ferry",
            "systemId": "wayfarer",
            "position": [
              950,
              80,
              1500
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Sera’s passenger ferry Open Choice",
                "role": "passenger-ferry"
              }
            ],
            "route": {
              "destination": [
                75,
                80,
                2750
              ],
              "speed": 50
            },
            "hostile": false,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "escort",
          "group": "sera-passenger-ferry",
          "systemId": "wayfarer",
          "destination": [
            75,
            80,
            2750
          ],
          "radius": 210,
          "minSurvivors": 1
        },
        "timeout": 240,
        "onSuccess": "departureReceipt",
        "onFailure": "ferryLost"
      },
      "departureReceipt": {
        "title": "An answer she authorized",
        "text": "The ferry reaches its departure lane. Sera sends Nella a message saying she chose where to go, but keeps her final address private. An answer to a welfare inquiry has become an actual safe departure.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "receipt",
            "label": "Record Sera’s chosen departure and retain her privacy",
            "consequence": "180 cr per participating pilot, plus any previously disclosed ledger payment. Sera’s surviving departure is recorded without publishing a forwarding address.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "sera-status",
                "value": "departed"
              },
              {
                "type": "flag",
                "key": "sera-safe",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          }
        ]
      },
      "extractionBlocked": {
        "title": "The armed claim remains unresolved",
        "text": "The retriever was destroyed or could not be safely disarmed. Sera remains inside Wayfarer’s neutral port; you cannot promise the ferry captain a safe departure.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Tell Nella the requested extraction did not happen",
            "consequence": "No extraction fee. Sera is waiting at the port, not counted as rescued or dead.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "sera-status",
                "value": "blocked"
              },
              {
                "type": "flag",
                "key": "sera-safe",
                "value": false
              }
            ]
          }
        ]
      },
      "ferryLost": {
        "title": "A ferry that did not reach its lane",
        "text": "Sera’s passenger ferry was lost before the departure handoff. The receiving contact refuses to turn the earlier welfare reply into a false rescue record.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "loss",
            "label": "Record the ferry loss and notify Nella",
            "consequence": "No extraction fee. Sera’s loss persists; no later contact is silently substituted for her.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "sera-status",
                "value": "ferry-lost"
              },
              {
                "type": "flag",
                "key": "sera-safe",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "telepath-volunteer",
    "version": 2,
    "kind": "arc",
    "title": "The right to say no",
    "contact": {
      "name": "Nella Orr",
      "role": "Volunteer coordinator",
      "systemId": "wayfarer",
      "portId": "wayfarer-port"
    },
    "premise": "A defense captain needs volunteers for dangerous telepathic work. Nella wants to help, but the contract treats withdrawal as desertion before anyone has even agreed to serve.",
    "stakes": "Combat-capable ship recommended. 260 cr per pilot. Destroy two marked raiders within 260 seconds; the trainees remain in port. The charter’s withdrawal terms change who will cooperate with later Alliance relief.",
    "requirements": {
      "resolved": [
        "telepath-door"
      ],
      "minYear": 2260
    },
    "start": "contract",
    "rewards": {
      "credits": 260,
      "failureCredits": 0
    },
    "nodes": {
      "contract": {
        "title": "A volunteer cannot be requisitioned",
        "text": "The captain calls the withdrawal clause a wartime necessity. Nella says the work is real and dangerous, but a signature bought with a threat is not an answer. She asks you to witness one of three contracts before the trainees’ transport leaves.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "withdrawal",
            "label": "Require an independent right to withdraw before deployment",
            "consequence": "The captain accepts fewer trainees. Nella participates as a civilian advocate, and medical support is kept separate from military consent.",
            "next": "meet",
            "effects": [
              {
                "type": "flag",
                "key": "telepath-volunteers",
                "value": "independent"
              },
              {
                "type": "reputation",
                "faction": "ranger",
                "amount": 3
              }
            ]
          },
          {
            "id": "limited",
            "label": "Negotiate a single named assignment with an expiry date",
            "consequence": "The captain gets a bounded commitment and a hearing for disputes. Nella agrees to witness the assignment without endorsing future service.",
            "next": "meet",
            "effects": [
              {
                "type": "flag",
                "key": "telepath-volunteers",
                "value": "bounded"
              },
              {
                "type": "reputation",
                "faction": "ranger",
                "amount": 2
              }
            ]
          },
          {
            "id": "pressure",
            "label": "Witness the captain’s indefinite wartime contract",
            "consequence": "A 70 cr supplement per pilot. Some trainees sign to keep treatment and housing; the independent network records the coercive terms.",
            "next": "meet",
            "effects": [
              {
                "type": "credits",
                "amount": 70
              },
              {
                "type": "flag",
                "key": "telepath-volunteers",
                "value": "coerced"
              },
              {
                "type": "flag",
                "key": "telepath-network-trust",
                "value": false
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
      "meet": {
        "title": "Reach the outer interception lane",
        "text": "Nella keeps the trainees in port while you reach the outer lane. Two raiders have announced an attack on their training route. The interception begins when an enrolled pilot reaches the rendezvous.",
        "objective": {
          "type": "travel",
          "systemId": "wayfarer",
          "position": [
            500,
            60,
            1250
          ],
          "radius": 650
        },
        "onSuccess": "protect"
      },
      "protect": {
        "title": "Stop the raiders before departure",
        "text": "Two marked raiders are approaching the staging lane. Destroy both within 260 seconds. A disabled but living raider is not destroyed. Nella and the trainees remain in port; no transport has departed into the attack.",
        "enter": [
          {
            "type": "spawn",
            "group": "volunteer-raiders",
            "systemId": "wayfarer",
            "position": [
              1350,
              120,
              2200
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Training-route raider",
                "role": "attacker",
                "count": 2
              }
            ],
            "route": {
              "destination": [
                500,
                60,
                1250
              ],
              "speed": 50
            },
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "destroy",
          "group": "volunteer-raiders"
        },
        "timeout": 260,
        "onSuccess": "settle",
        "onFailure": "lost"
      },
      "settle": {
        "title": "A contract with names on both sides",
        "text": "The raiders are stopped and the trainees remain safe in port. They can arrange their own departure. Nella keeps the signed copy, including the obligations of the captain who wanted volunteers. This agreement can be checked.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "file",
            "label": "Leave each trainee a copy of the witnessed terms",
            "consequence": "The 260 cr fee pays with the declared supplement, if any. The trainees kept safe in port and their contract shape the later relief network.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "volunteer-transport-safe",
                "value": true
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "Departure postponed",
        "text": "The raiders were not stopped in time. Nella postpones the trainees’ departure; they remain in port. Their later participation cannot be promised.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "record",
            "label": "Record the postponed departure",
            "consequence": "No 260 cr success fee. The trainees remain in port; later relief cannot rely on this group.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "volunteer-transport-safe",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "telepath-home",
    "version": 3,
    "kind": "arc",
    "title": "After the promises",
    "contact": {
      "name": "Nella Orr",
      "role": "Civilian sanctuary petitioner",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "After the crisis around Byron’s followers, an original group of survivors wants housing that does not depend on being useful to someone powerful. Nella asks for a charter rather than another savior.",
    "stakes": "One hold unit of building supplies. 310 cr per pilot. A recognized charter offers legal accountability, an anonymous route risks confiscation, and a patron’s restrictions offer stability at a price. On success, each enrolled pilot also receives one shield outfit: Regular 80%, Rare 15%, Unique 5%. Oversize rewards wait for collection at the issuing berth.",
    "requirements": {
      "resolved": [
        "telepath-volunteer"
      ],
      "minYear": 2262
    },
    "start": "charter",
    "rewards": {
      "credits": 310,
      "failureCredits": 0,
      "rewardFamily": "shield",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      }
    },
    "nodes": {
      "charter": {
        "title": "What survives the charismatic leader?",
        "text": "Nella has seen how a promise of belonging can turn into pressure to obey. The families are not asking you to undo Byron’s fate. They need a room, a grievance procedure and the right to leave. Copper Exchange offers three receiving arrangements.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "mutual",
            "label": "Use the independent volunteers’ charter as the sanctuary’s guarantor",
            "when": {
              "all": [
                {
                  "flag": "telepath-volunteers",
                  "equals": "independent"
                },
                {
                  "flag": "volunteer-transport-safe",
                  "equals": true
                }
              ]
            },
            "consequence": "The volunteers kept safe become guarantors rather than owners. A 40 cr supplement per pilot helps the recognized civilian room open without compulsory service.",
            "next": "lawful",
            "effects": [
              {
                "type": "cargo",
                "id": "telepath-home-supplies",
                "name": "Mutual-aid sanctuary fittings",
                "quantity": 1
              },
              {
                "type": "credits",
                "amount": 40
              },
              {
                "type": "flag",
                "key": "telepath-home",
                "value": "mutual"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ],
            "requirement": "Requires the trainees to have been kept safe in “The right to say no” under an independent right-to-withdraw contract."
          },
          {
            "id": "recognized",
            "label": "Witness a recognized independent tenancy charter",
            "consequence": "Lawful delivery. Residents have named legal standing and a public address; privacy is protected by a limited record rather than secrecy alone.",
            "next": "lawful",
            "effects": [
              {
                "type": "cargo",
                "id": "telepath-home-supplies",
                "name": "Sanctuary room fittings",
                "quantity": 1
              },
              {
                "type": "flag",
                "key": "telepath-home",
                "value": "recognized"
              }
            ]
          },
          {
            "id": "anonymous",
            "label": "Protect an anonymous receiving route",
            "consequence": "The unregistered shipment must arrive undetected. Residents gain privacy but cannot rely on the public charter to defend their berth.",
            "next": "quiet",
            "effects": [
              {
                "type": "cargo",
                "id": "telepath-home-supplies",
                "name": "Unregistered sanctuary fittings",
                "quantity": 1,
                "contraband": true,
                "inspection": "patrol"
              },
              {
                "type": "flag",
                "key": "telepath-home",
                "value": "anonymous"
              }
            ]
          },
          {
            "id": "patron",
            "label": "Accept the patron’s supervised housing",
            "consequence": "Lawful delivery and a 50 cr supplement per pilot. Residents receive stable housing with compulsory visitor disclosure.",
            "next": "lawful",
            "effects": [
              {
                "type": "cargo",
                "id": "telepath-home-supplies",
                "name": "Patron-funded sanctuary fittings",
                "quantity": 1
              },
              {
                "type": "credits",
                "amount": 50
              },
              {
                "type": "flag",
                "key": "telepath-home",
                "value": "supervised"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          }
        ]
      },
      "lawful": {
        "title": "Supply the chosen receiving berth",
        "text": "Deliver the fittings to Copper Exchange. The residents travel by a separate scheduled passenger booking; Nella has kept a signed copy for every resident.",
        "objective": {
          "type": "deliver",
          "cargo": "telepath-home-supplies",
          "systemId": "copper_exchange",
          "portId": "copper_exchange-port"
        },
        "onSuccess": "opening",
        "onFailure": "lost"
      },
      "quiet": {
        "title": "Supply the anonymous room undetected",
        "text": "Take the confidential consignment to Copper Exchange without customs detection. The families know this route has less institutional protection if it fails. A marked mobile customs inspector covers the direct arrival lane. Stay more than 420 m from that ship with the undeclared shipment; take a wider route to the berth.",
        "objective": {
          "type": "smuggle",
          "cargo": "telepath-home-supplies",
          "systemId": "copper_exchange",
          "portId": "copper_exchange-port",
          "mustAvoidDetection": true,
          "detectorGroup": "sanctuary-customs",
          "detectionRadius": 420
        },
        "onSuccess": "opening",
        "onFailure": "lost",
        "enter": [
          {
            "type": "spawn",
            "group": "sanctuary-customs",
            "systemId": "copper_exchange",
            "position": [
              200,
              80,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Copper Exchange customs inspector",
                "role": "customs-checkpoint",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ]
      },
      "opening": {
        "title": "The right to close the door",
        "text": "The receiving office signs for the fittings and the residents keep copies of their own terms. Nella asks no one to declare loyalty in exchange for a bed.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "handoff",
            "label": "Leave the keys and the charter with the residents",
            "consequence": "Full fee with the disclosed supplement, if any. Medical supplies at Copper Exchange are priced 10% below their usual rates as the mutual-aid room opens.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "telepath-home-open",
                "value": true
              },
              {
                "type": "price",
                "systemId": "copper_exchange",
                "commodityId": "medical-supplies",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "A promise not yet kept",
        "text": "The fittings did not arrive. The families keep their own travel documents and choose temporary accommodation rather than being told to occupy an unfinished sanctuary.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "tell",
            "label": "Tell the receiving office the room is not ready",
            "consequence": "No charter fee. The room remains closed and no survivor is claimed as successfully housed.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "telepath-home-open",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "culture-elder",
    "version": 2,
    "kind": "arc",
    "title": "What an elder owes",
    "contact": {
      "name": "Ta’Ren",
      "role": "Narn community custodian",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Ta’Ren needs a living G’Quan Eth plant for a community observance. His niece thinks the last shared credits should pay the departing workers’ wages instead.",
    "stakes": "One cargo hold unit. 125 cr per pilot. A living ritual plant must be carried from a licensed grower; the community decides whose contribution and work are acknowledged. Successful service earns a personal basic Narn purchase license, including the Frazi hull; hull purchase still costs credits at that vendor.",
    "requirements": {
      "minYear": 2258
    },
    "start": "dispute",
    "rewards": {
      "credits": 125,
      "failureCredits": 0,
      "licenses": [
        {
          "vendor": "narn",
          "level": 2
        }
      ]
    },
    "nodes": {
      "dispute": {
        "title": "Tradition has a bill",
        "text": "Ta’Ren calls the observance a duty to people who died far from home. His niece calls the unpaid kitchen shift a duty to people still here. They agree a licensed grower at Wayfarer can release a community-funded plant. Neither has agreed whose name should be on the offering.",
        "objective": {
          "type": "dock",
          "systemId": "wayfarer",
          "portId": "wayfarer-port"
        },
        "onSuccess": "plant"
      },
      "plant": {
        "title": "Carry the living plant",
        "text": "The grower supplies one protected plant case. Return it to Babylon 5 for the community observance. The grower has included the cultivation permit with the case.",
        "enter": [
          {
            "type": "cargo",
            "id": "gquan-eth-case",
            "name": "Licensed living G’Quan Eth plant",
            "quantity": 1
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "gquan-eth-case",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "offering",
        "onFailure": "lost"
      },
      "offering": {
        "title": "Who made the observance possible?",
        "text": "The plant has arrived. Ta’Ren’s niece has fed the workers while the elders prepared. Ta’Ren can call her work a contribution without asking her to profess a belief she does not hold.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "shared",
            "label": "Witness a shared offering that names the kitchen workers",
            "consequence": "Full fee. Ta’Ren acknowledges living obligations alongside remembrance; his niece becomes a willing contact for later relief.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "narn-observance",
                "value": "shared"
              },
              {
                "type": "flag",
                "key": "narn-niece-trust",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": 3
              }
            ]
          },
          {
            "id": "elder",
            "label": "Leave the elders to dedicate it under the established household names",
            "consequence": "Full fee. The rite proceeds, but the niece’s unacknowledged work sharpens her disagreement with Ta’Ren.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "narn-observance",
                "value": "household"
              },
              {
                "type": "flag",
                "key": "narn-niece-trust",
                "value": false
              },
              {
                "type": "reputation",
                "faction": "narn",
                "amount": 1
              }
            ]
          },
          {
            "id": "wages",
            "label": "Ask the elders to publish the remaining wage obligation",
            "consequence": "Full fee. The observance proceeds with an explicit pledge to settle the workers’ account; the community stops pretending spiritual duty cancels debt. Preserved food in Epsilon is priced 5% below its usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "narn-observance",
                "value": "witnessed-wages"
              },
              {
                "type": "flag",
                "key": "narn-niece-trust",
                "value": true
              },
              {
                "type": "price",
                "systemId": "epsilon",
                "commodityId": "preserved-food",
                "multiplier": 0.95
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "A loss is not an impiety",
        "text": "The cultivated plant was lost in transit. The elders must decide how to observe without it; the niece still expects the workers to be paid.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "tell",
            "label": "Tell both generations what happened",
            "consequence": "No fee. Ta’Ren records the failed transport without blaming a worker or inventing a completed ritual.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "narn-observance",
                "value": "plant-lost"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "culture-body",
    "version": 2,
    "kind": "arc",
    "title": "A body is not a banner",
    "contact": {
      "name": "Shaal",
      "role": "Minbari worker’s relative",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "A Minbari worker has died during a disputed inspection. A religious official wants the funeral used to denounce the employer; the worker’s relative wants the body returned and the investigation kept honest.",
    "stakes": "A civilian funeral tender must reach a neutral custody rendezvous. 210 cr per pilot. One armed private retriever may attack; protecting the tender matters more than pursuing the fighter. Successful service earns a personal basic Minbar purchase license, including the Flyer hull; hull purchase still costs credits at that vendor.",
    "requirements": {
      "resolved": [
        "culture-elder"
      ],
      "minYear": 2259
    },
    "start": "custody",
    "rewards": {
      "credits": 210,
      "failureCredits": 0,
      "licenses": [
        {
          "vendor": "minbar",
          "level": 2
        }
      ]
    },
    "nodes": {
      "custody": {
        "title": "Ask the relative before the officials",
        "text": "Shaal does not reject the religious custodian. She rejects being told what her brother’s death must mean. The employer’s private retriever is demanding custody of the tender. Independent counsel has arranged a neutral handoff away from the station.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "family",
            "label": "Witness the family’s neutral custody agreement",
            "consequence": "Protect the tender’s route and preserve the right to investigate. Shaal decides the receiving rites with her own custodian.",
            "next": "rendezvous",
            "effects": [
              {
                "type": "flag",
                "key": "funeral-custody",
                "value": "family"
              }
            ]
          },
          {
            "id": "official",
            "label": "Support the official custodian’s public funeral claim",
            "consequence": "The same neutral handoff is protected, but the official may present the funeral as a political indictment before the inquiry finishes.",
            "next": "rendezvous",
            "effects": [
              {
                "type": "flag",
                "key": "funeral-custody",
                "value": "public"
              }
            ]
          }
        ]
      },
      "rendezvous": {
        "title": "Meet the funeral tender",
        "text": "Fly to Epsilon’s neutral handoff lane. The tender carries the remains under a family custody seal; it is not a prize vessel.",
        "objective": {
          "type": "travel",
          "systemId": "epsilon",
          "position": [
            1800,
            100,
            1500
          ],
          "radius": 600
        },
        "onSuccess": "tender"
      },
      "tender": {
        "title": "Protect the agreed handoff",
        "text": "The private retriever has opened fire on the tender instead of respecting the custody agreement. Defend the tender to the rendezvous. The family needs its safety more than a perfect kill tally.",
        "enter": [
          {
            "type": "spawn",
            "group": "minbari-funeral-tender",
            "systemId": "epsilon",
            "position": [
              1800,
              100,
              1500
            ],
            "ships": [
              {
                "hullId": "cargo",
                "name": "Family funeral tender Quiet Return",
                "role": "funeral-tender"
              }
            ],
            "route": {
              "destination": [
                800,
                90,
                1000
              ],
              "speed": 42
            },
            "formation": "loose",
            "hostile": false
          },
          {
            "type": "spawn",
            "group": "private-retriever",
            "systemId": "epsilon",
            "position": [
              2400,
              180,
              1700
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Private custody retriever",
                "role": "attacker"
              }
            ],
            "hostile": true,
            "attackGroup": "minbari-funeral-tender",
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "escort",
          "group": "minbari-funeral-tender",
          "systemId": "epsilon",
          "destination": [
            800,
            90,
            1000
          ],
          "radius": 210,
          "minSurvivors": 1
        },
        "timeout": 210,
        "onSuccess": "handoff",
        "onFailure": "lost"
      },
      "handoff": {
        "title": "Return the signed custody seal",
        "text": "Dock at Babylon 5. The neutral custodian has accepted the tender and gives Shaal the sealed handoff record. The employer still faces an inquiry; a funeral does not substitute for its evidence.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "settle"
      },
      "settle": {
        "title": "A relative, not a symbol",
        "text": "Shaal thanks the tender’s captain by name. Whatever public meaning the custodian gives the funeral, the family now has the custody record and the right to contest it.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "give",
            "label": "Leave the custody record with Shaal",
            "consequence": "Full fee. The tender reaches its agreed custodian with a verifiable handoff; Minbari civilian trust improves.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "funeral-family-safe",
                "value": true
              },
              {
                "type": "reputation",
                "faction": "minbari",
                "amount": 3
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "No peaceful handoff",
        "text": "The tender did not reach the neutral rendezvous. Shaal refuses a public story calling the transfer successful.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "report",
            "label": "Acknowledge the failed custody promise",
            "consequence": "No fee. The family’s receiving arrangement remains unresolved.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "funeral-family-safe",
                "value": false
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "culture-house",
    "version": 2,
    "kind": "arc",
    "title": "The house and its dependents",
    "contact": {
      "name": "Varo Senn",
      "role": "Centauri house broker",
      "systemId": "copper_exchange",
      "portId": "copper_exchange-port"
    },
    "premise": "A minor Centauri household cannot pay its creditors. Varo can save its title by assigning its dependents’ contracts; the dependents have found a neutral berth of their own.",
    "stakes": "One hold unit of legal deeds. 280 cr per pilot. Buy an independent release for 65 cr up front, accept a witnessed repayment term without an up-front cost, or side with the house’s creditor. Successful service earns a personal basic Centauri Prime purchase license, including the Sentri hull; hull purchase still costs credits at that vendor.",
    "requirements": {
      "resolved": [
        "culture-body"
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
        "text": "Varo calls the house an obligation inherited across generations. Its cook asks whether her children inherited the same debt. Neutral counsel can record an independent release or a time-limited repayment arrangement; the creditor wants the original deeds delivered unchanged.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "narn",
            "label": "Accept a reciprocal release bond from Ta’Ren’s niece",
            "when": {
              "flag": "narn-niece-trust",
              "equals": true
            },
            "consequence": "No up-front cost. A Narn community member backs Centauri dependents because their freedom is not their house’s war record. The neutral release is filed at Babylon 5.",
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
            "requirement": "Requires acknowledging the kitchen workers or publishing the unpaid wage obligation in “What an elder owes”."
          },
          {
            "id": "release",
            "label": "Pay 65 cr for the independent release bond",
            "consequence": "You pay 65 cr now. The released dependents choose their own receiving employer; the wing can earn the full 280 cr filing fee.",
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
            "label": "Witness a fixed repayment term with a right of appeal",
            "consequence": "No up-front cost. The dependents accept a limited obligation with counsel named in the deed; Varo keeps a reduced house title.",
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
            "label": "Carry the creditor’s original dependent contracts",
            "consequence": "A 90 cr supplement per pilot. The house title survives by transferring the dependents’ labor; the neutral berth offer is lost.",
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
      "filing": {
        "title": "File the protected agreement at Babylon 5",
        "text": "Carry the deeds to Babylon 5’s receiving office. The dependents have their own passenger bookings; your task is to make the signed terms enforceable before a creditor substitutes another copy.",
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
        "title": "Return the unchanged deeds to the creditor",
        "text": "Deliver the original contracts to the Centauri Prime receiving office. Varo has warned the dependents that the neutral berth is no longer protected by the house.",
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
        "text": "Varo receives the filing receipt. The household will remember whether the title survived through shared restraint or someone else’s lost freedom. He cannot call the choice a merely administrative detail.",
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
        "text": "The papers never reached their receiving office. Varo and counsel must negotiate again; nobody can enforce a filing that did not happen.",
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
      }
    }
  },
  {
    "id": "culture-remembrance",
    "version": 2,
    "kind": "arc",
    "title": "A place at the remembrance",
    "contact": {
      "name": "Leth Oran",
      "role": "Brakiri family representative",
      "systemId": "brakir",
      "portId": "brakir-port"
    },
    "premise": "In the wake of the Day of the Dead, a Brakiri family disputes who belongs at a private remembrance. A Drazi convoy mediator helps an estranged daughter recover her father’s ordinary tool case and an acknowledged place in its history.",
    "stakes": "One hold unit. No planned combat. 230 cr per pilot. Return a personal object and decide whether an excluded daughter’s name belongs on its receiving record. No resurrection, repeatable apparition or supernatural loot is promised. On success, each enrolled pilot also receives one thruster outfit: Regular 80%, Rare 15%, Unique 5%. Oversize rewards wait for collection at the issuing berth. Successful service earns a personal basic Zhabar purchase license, including the Sky Serpent hull; hull purchase still costs credits at that vendor.",
    "requirements": {
      "resolved": [
        "culture-house"
      ],
      "minYear": 2262
    },
    "start": "object",
    "rewards": {
      "credits": 230,
      "failureCredits": 0,
      "rewardFamily": "thrusters",
      "odds": {
        "Regular": 80,
        "Rare": 15,
        "Unique": 5
      },
      "licenses": [
        {
          "vendor": "zhabar",
          "level": 2
        }
      ]
    },
    "nodes": {
      "object": {
        "title": "Something the dead actually used",
        "text": "Leth’s father maintained pumps at Copper Exchange. The tool case remains in the workshop where he left it. One relative wants a ceremonial object instead; Leth wants to bring back the worn tools that paid for the household. The workshop will release them at its receiving berth. Tirrik, a Drazi convoy representative, has witnessed the workshop’s custody agreement. His civilian bridge program recognizes captains who can return another culture’s property without claiming ownership of its memories.",
        "objective": {
          "type": "dock",
          "systemId": "copper_exchange",
          "portId": "copper_exchange-port"
        },
        "onSuccess": "return"
      },
      "return": {
        "title": "Bring the tool case home",
        "text": "The workshop releases the sealed case and its maintenance log. Return it to Brakir. Leth is travelling independently; she has asked you to carry an object, not mediate the truth of a private vision. Tirrik co-signs the receiving bond and will submit your completed service for basic civilian hull accreditation at Zhabar.",
        "enter": [
          {
            "type": "cargo",
            "id": "remembrance-tools",
            "name": "Family pump-maintenance tool case",
            "quantity": 1
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "remembrance-tools",
          "systemId": "brakir",
          "portId": "brakir-port"
        },
        "onSuccess": "names",
        "onFailure": "lost"
      },
      "names": {
        "title": "Whose name belongs on the record?",
        "text": "The family’s receiving clerk has left Leth’s name off the case record because she challenged her father before leaving home. Leth asks only that the work of bringing him home not be erased. No one can settle the argument by claiming the dead privately chose a winner. Tirrik refuses to choose the family’s beliefs for them, but requires a signed receipt so nobody can erase what was actually returned. Your wing’s custody work qualifies for his civilian convoy accreditation regardless of the family’s private attendance decision.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "include",
            "label": "Record Leth’s contribution and leave an invitation in her name",
            "consequence": "Full fee. The family’s account includes an estranged daughter without requiring reconciliation on command; the cooperative keeps machine spares at Brakir priced 10% below their usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "brakiri-remembrance",
                "value": "included"
              },
              {
                "type": "price",
                "systemId": "brakir",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 3
              }
            ]
          },
          {
            "id": "private",
            "label": "Give Leth her own signed receipt and respect her choice to stay away",
            "consequence": "Full fee. She keeps an acknowledged place in the record without being pressed to attend; machine spares at Brakir are priced 10% below their usual rates.",
            "next": "success",
            "effects": [
              {
                "type": "flag",
                "key": "brakiri-remembrance",
                "value": "private"
              },
              {
                "type": "price",
                "systemId": "brakir",
                "commodityId": "machine-spares",
                "multiplier": 0.9
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": 2
              }
            ]
          },
          {
            "id": "exclude",
            "label": "Sign the household’s record with Leth omitted",
            "consequence": "A 45 cr gratuity per pilot. The case returns, but the family’s public account erases the daughter who arranged it.",
            "next": "success",
            "effects": [
              {
                "type": "credits",
                "amount": 45
              },
              {
                "type": "flag",
                "key": "brakiri-remembrance",
                "value": "excluded"
              },
              {
                "type": "reputation",
                "faction": "civilian",
                "amount": -2
              }
            ]
          }
        ]
      },
      "lost": {
        "title": "A remembrance without the case",
        "text": "The case did not arrive. Leth still has her own memories; the family cannot claim the missing object was returned.",
        "objective": {
          "type": "choice"
        },
        "choices": [
          {
            "id": "answer",
            "label": "Tell Leth and the workshop the case was lost",
            "consequence": "No charter fee or lower machine-spares prices. The remembrance proceeds without an invented recovery.",
            "next": "failure",
            "effects": [
              {
                "type": "flag",
                "key": "brakiri-remembrance",
                "value": "case-lost"
              }
            ]
          }
        ]
      }
    }
  },
  {
    "id": "civilian-foundry",
    "version": 1,
    "kind": "arc",
    "title": "A foundry with an empty bin",
    "contact": {
      "name": "Oren Pell",
      "role": "Foundry purchasing agent",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Mara needs bulk ore for Kilo’s small foundry. A delayed commercial shipment leaves a repair crew waiting.",
    "stakes": "Deliver two real bulk ore crates at Kilo; the order consumes both. One pilot needs two hold units. 45 cr per enrolled pilot on success; two crates could instead sell for 18 cr at Kilo. No planned combat.",
    "requirements": {},
    "start": "supply",
    "rewards": {
      "credits": 45
    },
    "nodes": {
      "supply": {
        "title": "Bring the material to Kilo",
        "text": "One enrolled pilot must deliver the entire order from their own hold at Weather station Kilo. Mining, buying or legitimate trade are all acceptable; delivery consumes the goods.",
        "objective": {
          "type": "supply",
          "commodityId": "ore",
          "quantity": 2,
          "systemId": "epsilon",
          "portId": "surface"
        },
        "onSuccess": "success"
      }
    }
  },
  {
    "id": "civilian-freight",
    "version": 1,
    "kind": "arc",
    "title": "The repair crew’s next shift",
    "contact": {
      "name": "Oren Pell",
      "role": "Foundry purchasing agent",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "The foundry can work again, but its crew needs replacement maintenance parts before the next shift.",
    "stakes": "Two free hold units for physical freight from Babylon 5 to Kilo. 45 cr per enrolled pilot on delivery; no planned combat.",
    "requirements": {
      "completed": [
        "civilian-foundry"
      ]
    },
    "start": "freight",
    "rewards": {
      "credits": 45
    },
    "nodes": {
      "freight": {
        "title": "Carry the maintenance freight",
        "text": "Take the sealed two-unit shipment to Weather station Kilo.",
        "enter": [
          {
            "type": "cargo",
            "id": "civilian-maintenance",
            "name": "Maintenance freight",
            "quantity": 2
          }
        ],
        "objective": {
          "type": "deliver",
          "cargo": "civilian-maintenance",
          "systemId": "epsilon",
          "portId": "surface"
        },
        "onSuccess": "success",
        "onFailure": "failure"
      }
    }
  },
  {
    "id": "civilian-ore-order",
    "version": 1,
    "kind": "contract",
    "title": "Foundry ore order",
    "contact": {
      "name": "Oren Pell",
      "role": "Foundry purchasing agent",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Kilo’s foundry buys another small lot of bulk ore.",
    "stakes": "Deliver and consume two bulk ore crates at Kilo. One pilot needs two hold units. 45 cr per enrolled pilot on success; two crates could instead sell for 18 cr at Kilo. Repeatable, no planned combat.",
    "requirements": {
      "completed": [
        "civilian-foundry"
      ]
    },
    "start": "supply",
    "rewards": {
      "credits": 45
    },
    "nodes": {
      "supply": {
        "title": "Bring the material to Kilo",
        "text": "One enrolled pilot must deliver the entire order from their own hold at Weather station Kilo. Mining, buying or legitimate trade are all acceptable; delivery consumes the goods.",
        "objective": {
          "type": "supply",
          "commodityId": "ore",
          "quantity": 2,
          "systemId": "epsilon",
          "portId": "surface"
        },
        "onSuccess": "success"
      }
    }
  },
  {
    "id": "civilian-tungsten-order",
    "version": 1,
    "kind": "contract",
    "title": "Deep-belt purchase order",
    "contact": {
      "name": "Oren Pell",
      "role": "Foundry purchasing agent",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "The foundry has a standing request for tungsten concentrate. Large deep-belt asteroids can contain it.",
    "stakes": "Deliver and consume two tungsten concentrate crates at Kilo; one pilot needs two hold units. 130 cr per enrolled pilot. At Kilo the baseline market bid is 56 cr per crate before stock pressure; deep-belt travel and mining take time. Repeatable, no planned combat.",
    "requirements": {
      "completed": [
        "civilian-freight"
      ]
    },
    "start": "supply",
    "rewards": {
      "credits": 130
    },
    "nodes": {
      "supply": {
        "title": "Bring the material to Kilo",
        "text": "One enrolled pilot must deliver the entire order from their own hold at Weather station Kilo. Mining, buying or legitimate trade are all acceptable; delivery consumes the goods.",
        "objective": {
          "type": "supply",
          "commodityId": "tungsten-concentrate",
          "quantity": 2,
          "systemId": "epsilon",
          "portId": "surface"
        },
        "onSuccess": "success"
      }
    }
  },
  {
    "id": "credential-haven",
    "version": 1,
    "kind": "contract",
    "title": "A letter for its owner",
    "contact": {
      "name": "Iven Rell",
      "role": "Farpoint repair technician",
      "systemId": "farpoint_relay",
      "portId": "farpoint_relay-port"
    },
    "premise": "Iven promised a displaced associate that a sealed identity packet would reach its owner, not a broker collecting forwarding addresses. The owner offers a private token in return for protecting that confidence.",
    "stakes": "No credits. Repeatable personal verification grants a technomage haven route token; independent of compacts. Accepting or joining consents to this personal authorization. Carry one hold unit to New Harbor without entering a visible broker patrol’s 420 m detection radius; a wider approach is possible. Detection or loss fails and may add local heat.",
    "requirements": {},
    "start": "carry",
    "rewards": {
      "credits": 0,
      "permits": [
        "haven"
      ]
    },
    "nodes": {
      "carry": {
        "title": "Protect the packet’s owner",
        "text": "Carry the sealed packet to New Harbor Exchange. A marked broker patrol covers the direct lane. Stay more than 420 m away and take a wider route; detection ends the agreement.",
        "enter": [
          {
            "type": "cargo",
            "id": "haven-identity-packet",
            "name": "Sealed identity packet",
            "quantity": 1,
            "contraband": true,
            "inspection": "patrol"
          },
          {
            "type": "spawn",
            "group": "haven-broker-patrol",
            "systemId": "new_harbor",
            "position": [
              200,
              80,
              2100
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Forwarding broker inspector",
                "role": "customs-checkpoint",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "smuggle",
          "cargo": "haven-identity-packet",
          "systemId": "new_harbor",
          "portId": "harbor",
          "mustAvoidDetection": true,
          "detectorGroup": "haven-broker-patrol",
          "detectionRadius": 420
        },
        "onSuccess": "success",
        "onFailure": "failure"
      }
    }
  },
  {
    "id": "credential-vorlon",
    "version": 1,
    "kind": "contract",
    "title": "The second response",
    "contact": {
      "name": "Tesa Marr",
      "role": "Passage survey technician",
      "systemId": "valens_passage",
      "portId": "valens_passage-port"
    },
    "premise": "A boundary signal answers after the survey transmitter falls silent. Tesa wants an independent record before she accepts an intermediary’s invitation to treat the reply as permission.",
    "stakes": "No credits. Repeatable personal verification grants the exclusive vorlon compact and its route authorization. An opposing compact blocks enrollment and is never replaced. Accepting or joining consents to this personal authorization. Hold within 350 m of the marked relay vessel at 25 m/s or slower for 12 seconds, then report at the survey shelter. No planned combat.",
    "requirements": {},
    "start": "observe",
    "rewards": {
      "credits": 0,
      "permits": [
        "vorlon"
      ]
    },
    "nodes": {
      "observe": {
        "title": "Witness the delayed response",
        "text": "Approach the nonhostile boundary relay vessel, slow to 25 m/s or less and begin a sustained 12-second observation within 350 m. Leaving range interrupts the observation.",
        "enter": [
          {
            "type": "spawn",
            "group": "boundary-relay",
            "systemId": "valens_passage",
            "position": [
              2000,
              0,
              2000
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Boundary relay vessel",
                "role": "survey",
                "faction": "civilian",
                "stock": 0,
                "credits": 0
              }
            ],
            "hostile": false,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "scan",
          "group": "boundary-relay",
          "systemId": "valens_passage",
          "radius": 350,
          "duration": 12
        },
        "onSuccess": "report"
      },
      "report": {
        "title": "Compare the two records",
        "text": "Return the independent reading to Tesa at Passage Survey Shelter. The intermediary offers each enrolled pilot the compact described in the terms.",
        "objective": {
          "type": "dock",
          "systemId": "valens_passage",
          "portId": "valens_passage-port"
        },
        "onSuccess": "success"
      }
    }
  },
  {
    "id": "credential-shadow",
    "version": 1,
    "kind": "contract",
    "title": "Precision as a calling card",
    "contact": {
      "name": "Dalen Voss",
      "role": "Shadow-linked record broker",
      "systemId": "epsilon",
      "portId": "station"
    },
    "premise": "Dalen says a courier has taken a civilian navigation record. He wants the courier disabled intact so he can return the record—and use your precision as proof that his patron should recruit you.",
    "stakes": "No credits. Repeatable personal verification grants the exclusive shadow compact and its route authorization. An opposing compact blocks enrollment and is never replaced. Accepting or joining consents to this personal authorization. An armed marked courier can damage or destroy your ship. Disable it without destroying it, then report at Babylon 5. Destroying it fails; repair and ammunition costs are yours.",
    "requirements": {},
    "start": "disable",
    "rewards": {
      "credits": 0,
      "permits": [
        "shadow"
      ]
    },
    "nodes": {
      "disable": {
        "title": "Stop the courier intact",
        "text": "Disable the marked armed courier without destroying it. Dalen’s patron is using this request to judge and recruit you; returning the record does not make the patron benevolent.",
        "enter": [
          {
            "type": "spawn",
            "group": "credential-courier",
            "systemId": "epsilon",
            "position": [
              2000,
              0,
              2000
            ],
            "ships": [
              {
                "hullId": "starfury",
                "name": "Record courier",
                "role": "attacker",
                "faction": "outlaw"
              }
            ],
            "hostile": true,
            "formation": "loose"
          }
        ],
        "objective": {
          "type": "disable",
          "group": "credential-courier"
        },
        "onSuccess": "report",
        "onFailure": "failure"
      },
      "report": {
        "title": "Report to the broker",
        "text": "Return to Dalen at Babylon 5. He will return the record and offer each enrolled pilot the personal compact described in the terms.",
        "objective": {
          "type": "dock",
          "systemId": "epsilon",
          "portId": "station"
        },
        "onSuccess": "success"
      }
    }
  }
];

// Definitions now require a brief (BRIEF_REQUIRED); these frozen fixtures get the shared test brief.
export const legacyMissionDefinitions = legacyCatalog.map(definition=>definition.brief?definition:{...definition,brief:testBrief});
