try {
 emailField.value=sessionStorage.getItem('newsletterDraft')||''
 sessionStorage.removeItem('newsletterDraft')
} catch {}
if(location.hash==='#email') emailField.focus()

const editions={
 128:['How a small team built a world that feels alive','Start at the mill. When the sails turn, flour dust rises from a window and a baker crosses the bridge. At dusk, the sails slow and a light comes on upstairs. Three small changes let players infer an entire working day.','Try this with one location in your game. Sketch it at breakfast, noon and midnight. Keep the geometry fixed and change only sound, light and a single character’s routine.'],
 127:['Indie worlds, smarter tools, and solo dev lessons','The aqueduct in the distance is a promise. If players can see it from the first bend in the river, they’ll want to walk along its top. A solo designer can use that same structure as a landmark, a route and a reward.','Before building another level, play through your current one with the map turned off. Note the first place you get lost. Move one landmark into view and test again.'],
 126:['Meet the creators building the next wave of indie games','In A Short Hike, Adam Robinson-Yu turns a mountain climb into a series of small detours. Collecting golden feathers gives Claire the stamina to climb higher, but the people she meets give her reasons to linger.','In Celeste, Maddy Thorson and the team at Extremely OK Games use a mountain very differently. Short rooms and quick retries make a daunting ascent feel possible one jump at a time. What does your game ask players to notice on the way up?'],
 125:['AI in creative work: practical tools for indie creators','Try using a transcription tool such as Whisper on a playtest recording, with the player’s permission. Take the first moment they say “I thought…” and watch the ten seconds before it. The difference between expectation and outcome is often a useful design clue.','Keep the video nearby. A transcript can capture what a player said while missing the door they walked past three times. Check each proposed change against the footage before adding it to your task list.']
}
function issue(number){
 const [title,first,second]=editions[number]
 show('<span>Sample issue #'+number+'</span><h2>'+title+'</h2><p>'+first+'</p><p>'+second+'</p><button onclick="issue('+(number===125?128:number-1)+')">Read another issue →</button>')
 content.parentElement.scrollTop=0
}
