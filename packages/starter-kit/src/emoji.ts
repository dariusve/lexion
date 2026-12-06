/**
 * `@lexion-rte/starter-kit/emoji`: a set of common emoji with shortcodes for the `Emoji`
 * extension, in an entry of its own so it can be loaded on first use:
 *
 * ```ts
 * Emoji.configure({ emojis: () => import("@lexion-rte/starter-kit/emoji").then((m) => m.emojis) })
 * ```
 */
import type { EmojiItem } from "./extensions/emoji.js";

export type { EmojiItem } from "./extensions/emoji.js";

// One emoji per line: the character, its shortcodes (comma-separated, the first one names
// it) and search words.
const table = `
😀 grinning smile happy
😃 smiley happy joy
😄 smile happy joy laugh
😁 grin happy
😆 laughing,satisfied happy laugh
😅 sweat_smile hot relief
🤣 rofl lol laughing
😂 joy tears laugh
🙂 slightly_smiling_face smile
🙃 upside_down_face silly
😉 wink flirt
😊 blush proud smile
😇 innocent angel halo
🥰 smiling_face_with_three_hearts love crush
😍 heart_eyes love crush
🤩 star_struck eyes
😘 kissing_heart flirt kiss
😋 yum tongue delicious
😛 stuck_out_tongue tongue
😜 stuck_out_tongue_winking_eye prank silly
🤪 zany_face crazy goofy
🤑 money_mouth_face rich
🤗 hugs hug
🤭 hand_over_mouth quiet whoops
🤫 shushing_face silence quiet
🤔 thinking hmm think
🤐 zipper_mouth_face silence
🤨 raised_eyebrow suspicious
😐 neutral_face meh
😑 expressionless blank
😶 no_mouth mute silence
😏 smirk smug
😒 unamused meh
🙄 roll_eyes eyeroll
😬 grimacing awkward
😌 relieved whew
😔 pensive sad
😪 sleepy tired
🤤 drooling_face
😴 sleeping zzz
😷 mask sick ill
🤒 face_with_thermometer sick
🤕 face_with_head_bandage hurt
🤢 nauseated_face sick
🤮 vomiting_face sick
🤧 sneezing_face sick
🥵 hot_face heat
🥶 cold_face freezing
🥴 woozy_face dizzy
😵 dizzy_face
🤯 exploding_head mind blown shocked
🤠 cowboy_hat_face cowboy
🥳 partying_face party celebration birthday
😎 sunglasses cool
🤓 nerd_face geek
🧐 monocle_face inspect
😕 confused
😟 worried nervous
🙁 slightly_frowning_face sad
😮 open_mouth surprise wow
😯 hushed silence speechless
😲 astonished amazed gasp
😳 flushed embarrassed
🥺 pleading_face puppy eyes
😦 frowning
😧 anguished stunned
😨 fearful scared shocked
😰 cold_sweat nervous
😥 disappointed_relieved phew
😢 cry tear sad
😭 sob sad cry bawling
😱 scream horror shocked
😖 confounded
😣 persevere struggling
😞 disappointed sad
😓 sweat
😩 weary tired
😫 tired_face upset
🥱 yawning_face bored tired
😤 triumph smug
😡 rage angry
😠 angry mad annoyed
🤬 cursing_face swearing
😈 smiling_imp devil evil
💀 skull dead danger
💩 poop,hankey crap
🤡 clown_face
👻 ghost halloween
👽 alien ufo
🤖 robot bot
😺 smiley_cat cat
❤️ heart love
🧡 orange_heart love
💛 yellow_heart love
💚 green_heart love
💙 blue_heart love
💜 purple_heart love
🖤 black_heart love
🤍 white_heart love
💔 broken_heart sad
💕 two_hearts love
💯 100 score perfect
💥 boom,collision explode
💫 dizzy star
💬 speech_balloon comment chat
💭 thought_balloon thinking
💤 zzz sleeping
👋 wave hello goodbye
🤚 raised_back_of_hand
✋ hand,raised_hand highfive stop
🖖 vulcan_salute prosper
👌 ok_hand perfect
🤌 pinched_fingers
✌️ v victory peace
🤞 crossed_fingers luck hopeful
🤟 love_you_gesture
🤘 metal rock
🤙 call_me_hand
👈 point_left
👉 point_right
👆 point_up_2
👇 point_down
☝️ point_up
👍 +1,thumbsup approve ok yes
👎 -1,thumbsdown disapprove no
✊ fist,fist_raised power
👊 fist_oncoming,facepunch,punch attack
👏 clap praise applause
🙌 raised_hands hooray
👐 open_hands
🤲 palms_up_together
🤝 handshake deal
🙏 pray please hope thanks
✍️ writing_hand
💪 muscle strong flex
🧠 brain smart
👀 eyes look see
👁️ eye
👶 baby child
🧑 adult person
👨 man
👩 woman
🧓 older_adult
🙋 raising_hand
🤷 shrug
🤦 facepalm
🏃 runner,running exercise
💃 dancer dance
🐶 dog pet
🐱 cat pet
🐭 mouse
🐰 rabbit bunny
🦊 fox_face
🐻 bear
🐼 panda_face
🐨 koala
🐯 tiger
🦁 lion
🐮 cow
🐷 pig
🐸 frog
🐵 monkey_face
🙈 see_no_evil monkey blind ignore
🙉 hear_no_evil monkey deaf
🙊 speak_no_evil monkey mute
🐔 chicken
🐧 penguin
🐦 bird
🦄 unicorn
🐝 bee,honeybee
🐛 bug
🦋 butterfly
🐢 turtle slow
🐍 snake
🐙 octopus
🐬 dolphin
🐳 whale
🦈 shark
🌵 cactus
🎄 christmas_tree
🌲 evergreen_tree
🌳 deciduous_tree
🌴 palm_tree
🌱 seedling plant grow
🌿 herb
🍀 four_leaf_clover luck
🍁 maple_leaf canada
🍂 fallen_leaf autumn
🌷 tulip flower
🌹 rose flower
🌻 sunflower
🌸 cherry_blossom flower spring
💐 bouquet flowers
🌍 earth_africa globe world
🌎 earth_americas globe world
🌏 earth_asia globe world
🌙 crescent_moon night
⭐ star
🌟 star2 glow
✨ sparkles shiny
⚡ zap lightning thunder
🔥 fire hot flame lit
🌈 rainbow
☀️ sunny sun weather
⛅ partly_sunny weather cloud
☁️ cloud weather
🌧️ cloud_with_rain rain weather
❄️ snowflake winter cold
☃️ snowman winter
💧 droplet water
🌊 ocean wave sea
🍏 green_apple fruit
🍎 apple fruit
🍊 tangerine,orange fruit
🍋 lemon fruit
🍌 banana fruit
🍉 watermelon fruit
🍇 grapes fruit
🍓 strawberry fruit
🍒 cherries fruit
🍑 peach fruit
🍍 pineapple fruit
🥑 avocado
🍅 tomato
🥕 carrot
🌽 corn
🌶️ hot_pepper spicy
🥐 croissant
🍞 bread toast
🧀 cheese
🍳 fried_egg breakfast
🥓 bacon
🍔 hamburger burger
🍟 fries
🍕 pizza
🌭 hotdog
🌮 taco
🍣 sushi
🍜 ramen noodle
🍿 popcorn
🍩 doughnut donut
🍪 cookie
🎂 birthday cake
🍰 cake dessert
🍫 chocolate_bar
🍬 candy sweet
☕ coffee cafe espresso
🍵 tea
🍺 beer drink
🍻 beers cheers drink
🥂 clinking_glasses cheers celebration
🍷 wine_glass drink
🍸 cocktail drink
⚽ soccer football sports
🏀 basketball sports
🏈 football sports
⚾ baseball sports
🎾 tennis sports
🏆 trophy award win
🥇 1st_place_medal gold winner
🎯 dart target bullseye
🎮 video_game controller play
🎲 game_die dice
🧩 jigsaw puzzle
🎨 art painting design
🎵 musical_note music
🎶 notes music
🎤 microphone sing
🎧 headphones music
🎸 guitar music
🎉 tada party celebration hooray
🎊 confetti_ball party
🎈 balloon party birthday
🎁 gift present birthday
🎀 ribbon
🚗 car,red_car
🚕 taxi
🚌 bus
🚲 bike bicycle
✈️ airplane flight travel
🚀 rocket ship launch
🛸 flying_saucer ufo
🚢 ship
⏰ alarm_clock morning
⌛ hourglass time
⏳ hourglass_flowing_sand time
⌚ watch time
📱 iphone,mobile_phone smartphone
💻 computer laptop
⌨️ keyboard
🖥️ desktop_computer
🖨️ printer
🖱️ computer_mouse
💾 floppy_disk save
📷 camera photo
🎥 movie_camera film video
📺 tv television
📞 telephone_receiver phone call
🔋 battery power
🔌 electric_plug
💡 bulb idea light
🔦 flashlight
📚 books library
📖 book,open_book read
📝 memo,pencil document note
✏️ pencil2
🖊️ pen
📌 pushpin location
📎 paperclip
✂️ scissors cut
📁 file_folder directory
📂 open_file_folder
📅 date calendar
📆 calendar schedule
📈 chart_with_upwards_trend graph growth
📉 chart_with_downwards_trend graph
📊 bar_chart stats
📋 clipboard
🗑️ wastebasket trash
🔒 lock security private
🔓 unlock security
🔑 key password
🔨 hammer tool
🔧 wrench tool
⚙️ gear settings
🧰 toolbox
🔗 link
🧲 magnet
🧪 test_tube science
🔬 microscope science
💊 pill medicine
💰 moneybag dollar
💳 credit_card payment
💎 gem diamond
✉️ envelope,email mail letter
📧 e-mail email
📦 package box shipping
🏠 house home
🏢 office building work
🏥 hospital
🏫 school
⛺ tent camping
🗺️ world_map travel
🧭 compass navigation
✅ white_check_mark done yes
☑️ ballot_box_with_check checked
✔️ heavy_check_mark check done
❌ x cross no wrong
❎ negative_squared_cross_mark
➕ heavy_plus_sign plus add
➖ heavy_minus_sign minus
❓ question help
❗ exclamation,heavy_exclamation_mark bang important
⚠️ warning caution
🚫 no_entry_sign forbidden
⛔ no_entry stop
🛑 stop_sign
♻️ recycle environment
🔴 red_circle
🟢 green_circle
🔵 large_blue_circle,blue_circle
⚪ white_circle
⚫ black_circle
🟥 red_square
🟩 green_square
⬆️ arrow_up
⬇️ arrow_down
⬅️ arrow_left
➡️ arrow_right
🔄 arrows_counterclockwise refresh sync
🔁 repeat loop
🆕 new
🆗 ok
🆒 cool
🆓 free
🔔 bell notification
🔕 no_bell mute
📣 mega announcement
📢 loudspeaker announcement
🏁 checkered_flag finish race
🚩 triangular_flag_on_post red flag
🏳️ white_flag surrender
🏴 black_flag
`;

/** Common emoji with their shortcodes and search words. */
export const emojis: readonly EmojiItem[] = table
  .trim()
  .split("\n")
  .map((line) => {
    const [emoji = "", codes = "", ...tags] = line.split(" ");
    const shortcodes = codes.split(",");
    return {
      emoji,
      name: (shortcodes[0] ?? "").replace(/_/g, " "),
      shortcodes,
      tags
    };
  });
