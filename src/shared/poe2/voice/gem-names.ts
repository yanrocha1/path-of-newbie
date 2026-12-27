/** The game's gems with more than one word, from Path of Building's data. The others are too close to
 *  everyday words to look for in what a person says. */
export const GEM_NAMES: readonly string[] = `
Abiding Hex|Abundant Remnants|Abyssal Apparition|Abyssal Pact|Accelerated Growth
Acidic Concoction|Acute Affliction|Adhesive Grenades|Advancing Storm|Ahn's Citadel|Ahuana's Aid
Ailith's Chimes|Alchemist's Boon|Align Fate|Amanamu's Tithe|Ammo Conservation
Ancestral Advantage|Ancestral Aid|Ancestral Call|Ancestral Crescendo|Ancestral Cry
Ancestral Inferno|Ancestral Spirits|Ancestral Warrior Totem|Anchor Drop|Animus Exchange
Animus Splinters|Arakaali's Lust|Arbiter's Ignition|Arbiter's Reach|Arcane Parry|Arcane Surge
Archon of Chayula|Arctic Armour|Arctic Cyclone|Arctic Howl|Arctic Tomb|Arjun's Medal
Armour Break|Armour Breaker|Armour Demolisher|Armour Explosion|Armour Implosion
Armour Piercing Rounds|Arms Length|Arohongui's Bloodmoon|Artillery Ballista|Assassin's Mark
Astral Projection|Atalui's Bloodletting|Atmospheric Mana|Atziri's Allure|Atziri's Communion
Atziri's Impatience|Auto Reload|Avowed Inexorable Critical|Azmerian Swarms|Azmerian Wolf
Ball Lightning|Barrier Invocation|Bastion of Light|Batwing Brume|Beetle Swarm|Beguiling Shades
Bhatair's Vengeance|Biting Frost|Bitter Dead|Black Powder Blitz|Blade Conduit|Blade Eruption
Blade Plunge|Blade Vortex|Blade of Night|Blades of the Blackguard|Blazing Critical|Blazing Glare
Blazing Vortex|Bleeding Concoction|Blessing of Lunaris|Blinding Potency|Blood Boil|Blood Hunt
Blood Nova|Blood Pool|Blood Rage|Blood Reave|Blood Reservoir|Blood Sacrifice|Blood of the Arena
Bloodhound's Mark|Bloodied Blade|Bloodmoon Crystals|Bolstered Bulwark|Bone Blast|Bone Cage
Bone Offering|Bone Shrapnel|Bonespear Field|Boundless Energy|Bow Shot|Branching Fissures
Breachlord's Amalgam|Breachlord's Rift|Breaking Pin|Brittle Armour|Brutus' Brain|Buried Blade
Burning Effigy|Burning Inscription|Burst Nova|Bursting Fen Toad|Bursting Plague
Cackling Companions|Cadigan's Masterwork|Calculated Traps|Called Shots|Candlemaker's Incinerate
Cast on Block|Cast on Charm Use|Cast on Critical|Cast on Dodge|Cast on Elemental Ailment
Cast on Melee Kill|Cast on Melee Stun|Cast on Minion Death|Catalysing Elements
Catha's Brilliance|Chain Reaction|Chaos Attunement|Chaos Bolt|Chaos Mastery|Chaotic Freeze
Chaotic Surge|Charge Inhibitor|Charge Profusion|Charge Regulation|Charged Mark|Charged Shots
Charged Slash|Charged Sparks|Charged Staff|Charm Bounty|Chayula's Grasp|Cirel's Cultivation
Cleaving Stance|Cloak of Darkness|Close Combat|Cloud Of Vipers|Cluster Grenade|Cluster Trap
Cobra Lash|Coiling Bolts|Cold Attunement|Cold Exposure|Cold Inhibitor|Cold Mastery|Combat Frenzy
Combo Finisher|Compound Fracture|Compressed Duration|Concentrated Area|Concussive Runes
Concussive Spells|Concussive Trap|Conductive Runes|Conduit of the Stormy Seas|Considered Casting
Contingency Plan|Controlled Destruction|Controlled Hazard|Cool Headed|Cooldown Recovery
Corpse Conservation|Corrupting Cry|Coursing Current|Covenant of Beidat|Covenant of Ghorr
Covenant of K'Tash|Crackling Barrier|Crackling Palm|Crazed Minions|Creeping Chill|Cross Slash
Crossbow Shot|Crushing Earth|Crushing Fear|Crystalline Shards|Cull The Weak|Culling Strike
Curse on Block|Cursed Ground|Curtain Call|Dagger Stab|Dancing Mirages|Danse Macabre
Daresso's Passion|Dark Effigy|Dark Torture|Darktongue's Reproach|Dart Traps|Dead Ringer
Deadly Herald|Deadly Poison|Deadly Resolve|Decaying Hex|Deep Cuts|Deep Freeze|Defensive Stance
Defiance Banner|Delayed Gratification|Delayed Reaction|Demon Form|Demon Magus|Detonate Dead
Detonate Living|Detonate Minion|Detonating Arrow|Dialla's Desire|Doedre's Undoing|Dominus' Grasp
Double Barrel|Drain Ailments|Dread Banner|Dreamer's Path|Echoing Cry|Echoing Strikes
Einhar's Beastrite|Electrocuting Arrow|Electrocution Trap|Elemental Armament|Elemental Army
Elemental Confluence|Elemental Conflux|Elemental Discharge|Elemental Expression|Elemental Focus
Elemental Invocation|Elemental Penetration|Elemental Storm|Elemental Sundering|Elemental Surge
Elemental Weakness|Ember Fusillade|Emergency Reload|Empower Medallion|Encase in Jade
Encroaching Ground|Enduring Impact|Enduring Legacy|Energy Capacitor|Energy Retention
Enervating Nova|Engulf in Darkness|Enraged Warcry|Eonyr's Thunder|Eroding Sands
Escalating Poison|Escalating Totems|Escape Shot|Esh's Prowess|Esh's Radiance|Essence Drain
Essence Harvest|Eternal Flame|Eternal March|Eternal Mark|Eternal Rage|Eternal Screams
Ethereal Knives|Exploit Weakness|Explosive Concoction|Explosive Grenade|Explosive Retreat
Explosive Shot|Explosive Spear|Explosive Transmutation|Exposing Cry|Eye of Winter
Ezomyte Standard|Falling Thunder|Fan The Flames|Fangs of Agnar|Fangs of Frost|Feast of Flesh
Feasting Blade|Feeding Frenzy|Feral Invocation|Ferocious Roar|Fervent Cry|Fiery Death
Find Weakness|Fire Attunement|Fire Exposure|Fire Inhibitor|Fire Mastery|Fire Penetration
Fire Spell on Hit|Fire Trap|Fist Of Kalguur|Fist of War|Flame Breath|Flame Pillar|Flame Wall
Flash Grenade|Flesh Chunks|Flicker Strike|Focused Curse|Font of Anger|Font of Blood|Font of Mana
Forge Hammer|Forge of the Molten One|Fortifying Cry|Fragmentation Rounds|Fragments Of The Past
Frantic Rapid Attacks|Freezing Mark|Freezing Salvo|Freezing Shards|Freezing Trap
Frenzied Riposte|Frenzied Slicing|Fresh Clip|From the Icy Brink|Frost Bomb|Frost Darts
Frost Nexus|Frost Wall|Frostflame Nova|Frozen Locus|Frozen Spite|Fulminating Concoction
Fungal Terrain|Furious Slam|Fury of the Mountain|Galvanic Field|Galvanic Rounds
Galvanising Blades|Garukhan's Resolve|Gas Arrow|Gas Grenade|Gathering Storm|Gelid Palm
Gemini Surge|Ghost Dance|Glacial Bolt|Glacial Cascade|Glacial Lance|Gladiator's Prowess
Glorious Carnage|Graven Stakes|Greatwolf's Bane|Grim Bargain|Grim Feast|Grim Pillars
Grounding Rod|Growing Storm|Guatelitzi's Ablation|Hailstorm Rounds|Hammer of the Gods
Hand of Chayula|Harbinger of Madness|Hardy Totems|Harmonic Remnants|Hayoxi's Fulmination
Healing Runes|Heart of Ice|Heavy Projectiles|Heavy Swing|Heightened Accuracy|Heightened Charges
Heightened Curse|Helbrym's Hide|Her Declaration|Herald of Ash|Herald of Blood|Herald of Chayula
Herald of Ice|Herald of Plague|Herald of Thunder|Herald of the Royal Queen|Hex Bloom
High Velocity Rounds|His Foul Emergence|His Scattering Calamity|His Vile Intrusion
His Winnowing Flame|Hit and Run|Hollow Focus|Hollow Form|Hollow Resonance|Hollow Shell
Holy Descent|Holyflame Link|Honourbound Blade|Hulking Minions|Hyrri's Draw|Ice Bite
Ice Fragments|Ice Nova|Ice Shards|Ice Shot|Ice Strike|Ice-Tipped Arrows|Idle Hands|Imminent Doom
Impact Shockwave|Impaling Blade|Impending Doom|Incendiary Shot|Inevitable Agony
Inexorable Critical|Infernal Cry|Infernal Empowerment|Infernal Legion|Infernal Step
Infusion Inhibitor|Inner Rage|Innocence's Ambition|Intense Agony|Into The Shadows
Into the Breach|Iron Ward|Ixchel's Torment|Izaro's Prototype|Jagged Edge|Jagged Ground
Kalguuran Standard|Kalisa's Crescendo|Kaom's Madness|Karui Standard|Keeper of the Flame
Kelari's Malediction|Kelari, the Tainted Sands|Khatal's Rejuvenation|Killing Palm
Kinetic Overload|Kulemak's Dominion|Kurgal's Leash|Last Gasp|Lasting Ground|Lasting Shock
Leap Slam|Liberator's Chariot|Life Bounty|Life Drain|Life Leech|Life Remnants|Lightless Stalker
Lightning Arrow|Lightning Attunement|Lightning Bolt|Lightning Conduit|Lightning Exposure
Lightning Inhibitor|Lightning Mastery|Lightning Rod|Lightning Spear|Lightning Warp
Lingering Illusion|Living Bomb|Living Lightning|Long Fuse|Lunar Assault|Lunar Blessing
Lunar Bombardment|Lundara's Gale|Mace Strike|Magma Barrier|Magnetic Remnants|Magnetic Salvo
Magnified Area|Maligaro's Extraction|Malignant Growth|Mana Battery|Mana Bounty|Mana Burst
Mana Drain|Mana Flare|Mana Leech|Mana Remnants|Mana Tempest|Manifest Weapon
Mantra of Destruction|Maraketh Standard|Mark for Death|Mark of Siphoning|Master's Will
Measured Ammo Conservation|Meat Shield|Medved's Felling|Meginord's Pride|Midnight Zenith
Minion Instability|Minion Mastery|Minion Pact|Minion Splash|Mirage Deadeye|Mirror of Refraction
Mist Raven|Molten Blast|Molten Crash|Molten Forge|Molten Shower|Moment of Vulnerability
Morgana's Tempest|Morrigan's Insight|Mortar Cannon|Mountain's Wake|Murderous Intent
Navira, the Last Mirage|Neural Overload|Ngamahu's Fire|Nimble Reload|Nova Projectiles|Null Trap
Oaksworn Flame|Oil Barrage|Oil Grenade|Oisin's Oath|Olroth's Conviction|Olroth's Hubris
Open Wound|Opening Move|Orb of Storms|Overpowering Fury|Overwhelming Presence|Pain Offering
Paquate's Pact|Perfect Draw|Perfect Squall|Perfect Strike|Perfected Endurance|Permafrost Bolts
Perpetual Charge|Persistent Ground|Pervasive Profanity|Pestilent Volley|Phantasmal Arrow
Physical Mastery|Pinnacle of Power|Pinpoint Critical|Plague Bearer|Planned Fuse|Plasma Blast
Poison Spores|Poison Trap|Poisonburst Arrow|Polar Sparks|Potent Exposure|Power Leylines
Power Siphon|Powered by Verisium|Practical Magic|Practiced Combo|Primal Bounty|Primal Strikes
Profane Ritual|Projected Mirage|Projectile Acceleration|Prolonged Duration
Prolonged Electrocution|Prototype Seventeen|Punch Through|Puppet Master|Pure Brutality
Purity of Fire|Purity of Ice|Purity of Lightning|Pyromantic Pact|Quarterstaff Strike|Quill Burst
Raging Cry|Raging Spirits|Rain of Arrows|Rain of Blades|Rain of Steel|Raise Husk|Raise Shield
Raise Zombie|Rakiata's Flow|Rapid Assault|Rapid Attacks|Rapid Casting|Rapid Clip
Rapid Reposition|Rapid Shot|Ratha's Assault|Ravenous Swarm|Reaper's Invocation|Reinforced Totems
Release Toxins|Relentless Rage|Relentless Stun|Remnant Potency|Remnant Resonance
Remnants of Kalguur|Rending Apex|Rending Dash|Resilient Shades|Resonating Shield|Rhoa Mount
Righteous Descent|Rigwald's Ferocity|Rising Tempest|Rite of Restoration|Ritual Sacrifice
Ritualistic Curse|Rolling Magma|Rolling Slam|Romira's Requital|Runeforged Blades
Runic Extraction|Runic Infusion|Runic Reprieve|Runic Tempering|Rusted Spikes
Ruzhan, the Blazing Sword|Sacrificial Lamb|Sacrificial Offering|Sand Blink|Sand Scour
Sand and Death|Sand of the Dunes|Sanguine Revelry|Savage Fury|Scavenged Plating|Scouring Flame
Scrap Collector|Searing Flame|Second Wind|Seething Metal|Seismic Cry|Seismic Upheaval
Self Sacrifice|Selfless Remnants|Seraph's Heart|Serpent Bearer|Sevira's Devotion|Sevira's Malice
Shadow Assault|Shadow Extraction|Shadow Illusion|Shard Scavenger|Shard of Winter
Sharpened Blades|Shattering Concoction|Shattering Palm|Shattering Parry|Shattering Spite
Shield Charge|Shield Throw|Shield Wall|Shifting Rapid Casting|Shock Conduction|Shock Siphon
Shock and Awe|Shockburst Shards|Shockchain Arrow|Shocking Leap|Shockwave Totem|Short Fuse
Shrapnel Trap|Siege Ballista|Siege Cascade|Siege of Sands|Siege of Time|Sigil of Power
Silas' Hunger|Sin's Lament|Sione's Temper|Siphon Elements|Siphoning Strike|Siren's Scales
Sitting Duck|Skeletal Arsonist|Skeletal Brute|Skeletal Cleric|Skeletal Frost Mage
Skeletal Reaver|Skeletal Sniper|Skeletal Storm Mage|Skeletal Warrior|Skittering Stone
Slicing Winds|Slow Potency|Smash to Smithereens|Sniper's Mark|Soaring Midnight|Solar Orb
Solerai's Spite|Sorcery Ward|Soul Drain|Soul Extraction|Soul Offering|Spear Stab|Spear Throw
Spear of Solaris|Spectral Staggershot|Spectral Twinshot|Spectral Volley|Spell Cascade|Spell Echo
Spell Totem|Spiral Volley|Spiralling Conspiracy|Spirit Vessel|Spirit of Ngamahu
Spirits of Solerai|Splinter Totem|Splintering Ice|Staggering Palm|Starborn Onslaught
Static Shocks|Stomping Ground|Stone Ward|Storm Caster|Storm Lance|Storm Wave|Stormblast Bolts
Stormcaller Arrow|Streamlined Rounds|Strong Hearted|Styrn's Ferocity|Styrn's Mountain
Sulphite Grenade|Summon Infernal Hound|Summon Squire|Supercharged Slam|Supporting Fire
Surprise Attack|Suspend in Time|Swift Affliction|Sword Slash|Tacati's Ire|Tame Beast
Tangmazu's Thurible|Tasalio's Charge|Tasalio's Rhythm|Tawhoa's Tending|Tear Through Reality
Tecrod's Revenge|Tectonic Ground|Tectonic Slams|Temper Weapon|Tempest Bell|Tempest Flurry
Tempest of the Snowy Peaks|Temporal Chains|Temporal Rift|The Stars Answer|Thrashing Vines
Thrill of the Kill|Thundergod's Wrath|Thunderous Impact|Thunderous Leap|Time Freeze|Time Snap
Time of Need|Tornado Shot|Toxic Domain|Toxic Growth|Toxic Pustules|Trail of Caltrops
Trickster's Shard|Triskelion Cascade|Tul's Avalanche|Tul's Stillness|Uhtred's Augury
Uhtred's Constellation|Uhtred's Exodus|Uhtred's Omen|Uhtred's Rite|Unbound Avatar|Unerring Power
Unstable Ground|Urgent Totems|Uruk's Smelting|Uul-Netol's Embrace|Vaal Standard|Valako's Charge
Varashta's Blessing|Vaulting Impact|Verisium Manifestations|Vilenta's Propulsion|Vine Arrow
Viper Strike|Viper's Bite|Viridi's Lead|Virtuous Barrier|Vivid Stampede|Void Illusion
Volatile Dead|Volatile Shades|Volcanic Eruption|Volcanic Fissure|Voltaic Barrier|Voltaic Grenade
Voltaic Mark|Vorana's Siege|Vruun's Aftermath|Vruun's Inevitability|Walking Calamity|War Banner
Wardbound Minions|Warm Blooded|Wasting Hex|Wave of Frost|Weaver's Trap|Werewolf Pack
Whirling Assault|Whirling Blades|Whirling Slash|Whirlwind Lance|Whispers of the Damned
Wild Protector|Wildwood's Gifts|Wind Blades|Wind Blast|Wind Dancer|Wind Serpent's Fury|Wind Wave
Window of Opportunity|Wing Blast|Withering Presence|Withering Touch|Wolf Pack|Xibaqua's Rending
Xoph's Pyre|Zarokh's Refrain|Zarokh's Revolt|Zerphi's Infamy
`
  .trim()
  .split(/[|\n]/)
