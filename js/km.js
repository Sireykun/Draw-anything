/* km.js: Khmer is the default language. English strings are swapped for Khmer as they reach the page; anything not listed stays in English. */
(function (G) {
'use strict';
var lang = 'km';
try { lang = localStorage.getItem('da.lang') === 'en' ? 'en' : 'km'; } catch (e) {}
var D = Object.create(null);
`
Draw|គូរ
Write|សរសេរ
Home|ទំព័រដើម
My drawings|គំនូររបស់ខ្ញុំ
Pencil case|ប្រអប់ខ្មៅដៃ
Start|ចាប់ផ្ដើម
Back|ថយក្រោយ
Next|បន្ទាប់
Replay|មើលម្ដងទៀត
Finish|បញ្ចប់
Remove|លុបចេញ
Show it|បង្ហាញ
Hide it|លាក់
Slow|យឺត
Normal|ធម្មតា
Fast|លឿន
Squint|ព្រិចភ្នែក
Grid|ក្រឡា
Flip|ត្រឡប់
Bigger|ពង្រីក
Whole sheet|ក្រដាសទាំងសន្លឹក
The photo|រូបថត
Your paper|ក្រដាសរបស់អ្នក
Your photo|រូបថតរបស់អ្នក
Reference photo|រូបថតគំរូ
The reference photo|រូបថតគំរូ
Your drawing|គំនូររបស់អ្នក
Your writing|អក្សររបស់អ្នក
Yours|របស់អ្នក
Draw anything|គូរអ្វីក៏បាន
Draw anything, home|គូរអ្វីក៏បាន ទំព័រដើម
Draw or write|គូរ ឬ សរសេរ
What do you want to try?|តើអ្នកចង់សាកគូរអ្វី?
a fox, a face, my own dog|កញ្ជ្រោង មុខមនុស្ស ឬឆ្កែរបស់ខ្ញុំ
or start from one of these|ឬចាប់ផ្ដើមពីរូបទាំងនេះ
Pick a photo. Draw it on real paper, one step at a time.|ជ្រើសរូបមួយ ហើយគូរវាលើក្រដាសពិត ម្ដងមួយជំហាន។
Anything you can photograph|អ្វីក៏បានដែលអ្នកថតបាន
Your own photo|រូបថតផ្ទាល់ខ្លួន
From your own photo|ពីរូបថតផ្ទាល់ខ្លួន
Start with one of these|ចាប់ផ្ដើមជាមួយរូបណាមួយ
Surprise me|ជ្រើសឱ្យខ្ញុំ
More to draw|រូបផ្សេងទៀតសម្រាប់គូរ
All subjects|ប្រធានបទទាំងអស់
Choose a photo|ជ្រើសរូបថត
Open camera|បើកកាមេរ៉ា
Choose the subject|ជ្រើសអ្វីដែលត្រូវគូរ
Crop the photo|កាត់រូបថត
Use this part|ប្រើផ្នែកនេះ
Whole photo|រូបទាំងមូល
The whole photo|រូបទាំងមូល
Use this|ប្រើមួយនេះ
Drag across the part you want to draw.|អូសលើផ្នែកដែលអ្នកចង់គូរ។
There is no photo of that here yet. Any photo of your own gets the same six stages.|មិនទាន់មានរូបនោះនៅទីនេះទេ។ រូបថតផ្ទាល់ខ្លួនក៏មានប្រាំមួយដំណាក់កាលដូចគ្នា។
Every drawing goes through the same six stages|គំនូរគ្រប់រូបឆ្លងកាត់ប្រាំមួយដំណាក់កាលដូចគ្នា
Photo credits|ប្រភពរូបថត
Dancer|អ្នករាំ
Fox|កញ្ជ្រោង
Dog|ឆ្កែ
Person|មនុស្ស
Cat|ឆ្មា
Owl|សត្វទីទុយ
Hand|ដៃ
Portrait|រូបមនុស្ស
Boots|ស្បែកជើងកវែង
Pears|ផ្លែសារី
A whole figure in motion|រាងកាយទាំងមូលកំពុងធ្វើចលនា
Fur and a sharp face|រោម និងមុខស្រួច
A happy head in profile|ក្បាលរីករាយមើលពីចំហៀង
A face in strong light|មុខក្រោមពន្លឺខ្លាំង
Eyes and whiskers|ភ្នែក និងពុកមាត់
Feather patterns|លំនាំស្លាប
The classic hard one|រូបពិបាកដែលល្បីជាងគេ
Soft light, long hair|ពន្លឺទន់ សក់វែង
Shiny leather|ស្បែកភ្លឺរលោង
A gentle first drawing|គំនូរដំបូងងាយស្រួល
in pen over pencil|គូរប៊ិចពីលើខ្មៅដៃ
in graphite and chalk|ខ្មៅដៃ និងដីស
in brown pencil|ខ្មៅដៃពណ៌ត្នោត
in charcoal|ធ្យូងគំនូរ
with one pencil|ខ្មៅដៃមួយដើម
in pen|គូរដោយប៊ិច
in blue pen|ប៊ិចខៀវ
in indigo pencil|ខ្មៅដៃពណ៌ទឹកប៊ិច
in green pencil|ខ្មៅដៃពណ៌បៃតង
What will you draw with?|តើអ្នកនឹងគូរដោយអ្វី?
How long do you have?|តើអ្នកមានពេលប៉ុន្មាន?
Which pencil?|ខ្មៅដៃពណ៌អ្វី?
Which ink?|ទឹកប៊ិចពណ៌អ្វី?
What you need|សម្ភារៈដែលត្រូវការ
What you have|សម្ភារៈដែលអ្នកមាន
Skip to step one|ទៅជំហានទីមួយ
Sharpening pencils|កំពុងសំលៀងខ្មៅដៃ
Sketching|កំពុងគូរព្រាង
This photo could not be read.|មិនអាចអានរូបថតនេះបានទេ។
Only a pencil|មានតែខ្មៅដៃ
Pencil set|ឈុតខ្មៅដៃ
A pencil set|ឈុតខ្មៅដៃ
Charcoal|ធ្យូងគំនូរ
Colored pencil|ខ្មៅដៃពណ៌
Only a pen|មានតែប៊ិច
Pen, in dots|ប៊ិច គូរជាចំណុច
Pen over pencil|ប៊ិចពីលើខ្មៅដៃ
One pencil|ខ្មៅដៃមួយដើម
One pen|ប៊ិចមួយដើម
One pen, in dots|ប៊ិចមួយដើម ជាចំណុច
Any pencil and an eraser|ខ្មៅដៃណាក៏បាន និងជ័រលុប
Any pencil, and an eraser|ខ្មៅដៃណាក៏បាន និងជ័រលុប
HB, 4B and white chalk|HB, 4B និងដីសស
Soft, deep darks|ទន់ ងងឹតខ្លាំង
One color throughout|ពណ៌តែមួយពេញរូប
Any pen, no eraser|ប៊ិចណាក៏បាន មិនប្រើជ័រលុប
Tone from dots alone|ស្រមោលពីចំណុចសុទ្ធ
A pencil plan, inked over|ព្រាងដោយខ្មៅដៃ រួចគូសប៊ិច
A ballpoint or a fineliner|ប៊ិចធម្មតា ឬប៊ិចក្បាលតូច
5 min|៥ នាទី
15 min|១៥ នាទី
40 min|៤០ នាទី
A quick sketch with one flat shadow|គូររហ័ស ស្រមោលមួយកម្រិត
A study in three tones|ការសិក្សាស្រមោលបីកម្រិត
A finished drawing, down to the small details|គំនូរពេញលេញ រហូតដល់ព័ត៌មានលម្អិត
Stone blue|ខៀវប្រផេះ
Warm grey|ប្រផេះកក់ក្ដៅ
Cream|ពណ៌ក្រែម
White|ស
Indigo|ទឹកប៊ិច
Brown|ត្នោត
Teal|ខៀវបៃតង
Forest green|បៃតងចាស់
Plum|ស្វាយ
Black|ខ្មៅ
Blue|ខៀវ
Graphite|ខ្មៅដៃ
Blue pencil|ខ្មៅដៃខៀវ
Paper|ក្រដាស
Toned, with white chalk|ក្រដាសពណ៌ ប្រើដីសស
White, no chalk|ក្រដាសស មិនប្រើដីស
On toned paper the lights are drawn in white chalk. On white paper they are left empty.|លើក្រដាសពណ៌ ពន្លឺគូរដោយដីសស។ លើក្រដាសស ទុកចន្លោះទទេ។
Whatever suits the drawing|តាមតែសមនឹងគំនូរ
Each subject opens in its own medium|ប្រធានបទនីមួយៗប្រើសម្ភារៈរបស់វា
Every drawing opens in a way you can make with it.|គំនូរគ្រប់រូបនឹងបើកតាមរបៀបដែលអ្នកគូរបាន។
The same fox in each pencil.|កញ្ជ្រោងដដែលក្នុងខ្មៅដៃនីមួយៗ។
Pen ink|ទឹកប៊ិច
Plan lines|បន្ទាត់ព្រាង
The plan gets erased. A second color keeps it apart from the drawing.|បន្ទាត់ព្រាងនឹងត្រូវលុប។ ពណ៌ទីពីរជួយបែងចែកវាពីគំនូរ។
One pencil for everything|ខ្មៅដៃតែមួយសម្រាប់ទាំងអស់
Drawing hand|ដៃដែលប្រើគូរ
Turns the hatching and puts the photo on the other side.|ប្ដូរទិសគូសស្រមោល ហើយដាក់រូបថតនៅម្ខាងទៀត។
Right hand|ដៃស្ដាំ
Left hand|ដៃឆ្វេង
Speed of the demonstration|ល្បឿនបង្ហាញ
Your device asks for less motion, so steps appear at once.|ឧបករណ៍របស់អ្នកបិទចលនា ដូច្នេះជំហានបង្ហាញភ្លាមៗ។
Pencil on the paper|ខ្មៅដៃលើក្រដាស
Measure|វាស់
Plan|ព្រាង
Sketch|គូសរាង
Fill|ដាក់ស្រមោល
Polish|តុបតែងចុងក្រោយ
Mark the edges of the picture.|កំណត់គែមរូបភាព។
Find the height, the width and the middle.|រកកម្ពស់ ទទឹង និងចំណុចកណ្ដាល។
Block the shape in and mass the shadows.|ព្រាងរាងធំ និងដាក់ដុំស្រមោល។
Draw the real outline and the lines inside it.|គូសគែមពិត និងបន្ទាត់ខាងក្នុង។
Lay the tone in passes, light to dark.|ដាក់ស្រមោលជាស្រទាប់ ពីភ្លឺទៅងងឹត។
Darkest darks, then the brightest lights.|ងងឹតបំផុត រួចភ្លឺបំផុត។
Get ready|ត្រៀមខ្លួន
Edges|គែម
Furthest points|ចំណុចឆ្ងាយបំផុត
Halves|ចែកពាក់កណ្ដាល
Plumb line|បន្ទាត់ឈរ
Wrap|រុំជុំវិញ
Block in|ព្រាងរាង
Shadow shapes|រាងស្រមោល
Shadow mass|ដុំស្រមោល
Outline|គែមរូប
Inside lines|បន្ទាត់ខាងក្នុង
Small lines|បន្ទាត់តូចៗ
Lift the plan|លុបបន្ទាត់ព្រាង
First tone|ស្រមោលដំបូង
Core shadows|ស្រមោលស្នូល
Half tones|ស្រមោលពាក់កណ្ដាល
Cross hatch|គូសខ្វែង
Model|បង្កើតមាឌ
Lights|ពន្លឺ
Darkest darks|ងងឹតបំផុត
Brightest lights|ភ្លឺបំផុត
Sign it|ចុះហត្ថលេខា
More dots|បន្ថែមចំណុច
Short, faint touches.|គូសខ្លីៗ ស្រាលៗ។
Very light pressure.|សង្កត់ស្រាលខ្លាំង។
Light pressure.|សង្កត់ស្រាល។
Medium pressure.|សង្កត់មធ្យម។
Firm pressure.|សង្កត់ខ្លាំង។
An even, unhurried line.|គូសបន្ទាត់ស្មើ មិនប្រញាប់។
Lines close together.|បន្ទាត់ជិតគ្នា។
Lines set well apart.|បន្ទាត់ឃ្លាតពីគ្នា។
Dots close together.|ចំណុចជិតគ្នា។
Early steps match the photo. This mark means the choice is yours.|ជំហានដំបូងត្រូវតាមរូបថត។ សញ្ញានេះមានន័យថាអ្នកជាអ្នកសម្រេច។
Leave out any bump you think is too small to matter.|រំលងផ្នែកប៉ោងដែលអ្នកគិតថាតូចពេក។
Where a shadow fades out, you choose where its edge goes.|កន្លែងស្រមោលរលាយ អ្នកជ្រើសគែមរបស់វាដោយខ្លួនឯង។
Draw only the ones you would miss.|គូរតែបន្ទាត់ដែលខ្វះមិនបាន។
Lean the strokes whichever way suits your hand.|គូសផ្អៀងតាមទិសដែលស្រួលដៃអ្នក។
Put the darkest one where you want people to look first.|ដាក់ចំណុចងងឹតបំផុតត្រង់កន្លែងដែលចង់ឱ្យគេមើលមុន។
Where your drawing differs from the photo and you like it, keep it.|បើគំនូរខុសពីរូបថត តែអ្នកចូលចិត្ត ចូរទុកវា។
Each step plays here once. Draw it on your paper, then press Next.|ជំហាននីមួយៗបង្ហាញនៅទីនេះម្ដង។ គូរលើក្រដាសរបស់អ្នក រួចចុច បន្ទាប់។
A pen cannot be erased, so keep the first marks short and faint.|ប៊ិចលុបមិនបានទេ ដូច្នេះគូសដំបូងឱ្យខ្លី និងស្រាល។
Keep the first lines faint. They get erased later.|គូសបន្ទាត់ដំបូងស្រាលៗ ព្រោះនឹងលុបពេលក្រោយ។
The paper is held still|ក្រដាសត្រូវបានកាន់ឱ្យនឹង
Your first touches are short and faint|ការគូសដំបូងខ្លី និងស្រាល
Your first lines are light enough to erase|បន្ទាត់ដំបូងស្រាលល្មមអាចលុបបាន
Mark the edges of the picture|កំណត់គែមរូបភាព
The box has the same proportion as the photo|ប្រអប់មានសមាមាត្រដូចរូបថត
The diagonals cross in the middle|អង្កត់ទ្រូងកាត់គ្នានៅកណ្ដាល
The lines are faint|បន្ទាត់ស្រាល
Find the furthest points|រកចំណុចឆ្ងាយបំផុត
The box sits in the same place inside the frame as in the photo|ប្រអប់ស្ថិតនៅកន្លែងដូចក្នុងរូបថត
Its height against its width matches the photo|កម្ពស់ធៀបនឹងទទឹងត្រូវនឹងរូបថត
Halve the picture|ចែករូបភាពជាពាក់កណ្ដាល
Halve the box|ចែកប្រអប់ជាពាក់កណ្ដាល
Draw a line through the middle each way. Notice what each one passes through in the photo.|គូសបន្ទាត់កាត់កណ្ដាលទាំងពីរទិស។ សង្កេតថាវាកាត់អ្វីខ្លះក្នុងរូបថត។
The middle lines really are in the middle|បន្ទាត់កណ្ដាលពិតជានៅចំកណ្ដាល
Drop a plumb line|គូសបន្ទាត់ឈរ
Draw a level line|គូសបន្ទាត់ផ្ដេក
Mark the dark shapes|សម្គាល់រាងងងឹត
The plumb line is truly upright|បន្ទាត់ឈរត្រង់មែន
The level line is truly level|បន្ទាត់ផ្ដេកស្មើមែន
Each cross sits in the middle of a dark shape|សញ្ញាខ្វែងនីមួយៗនៅកណ្ដាលរាងងងឹត
Wrap it in straight lines|រុំវាដោយបន្ទាត់ត្រង់
Every line is straight|បន្ទាត់ទាំងអស់ត្រង់
Each line leans the same way as in the photo|បន្ទាត់នីមួយៗផ្អៀងដូចក្នុងរូបថត
Nothing pokes outside the wrap|គ្មានអ្វីលយចេញក្រៅ
Block in the shape|ព្រាងរាង
Still straight lines only|នៅតែប្រើបន្ទាត់ត្រង់
The gaps around the shape match the photo|ចន្លោះជុំវិញរាងត្រូវនឹងរូបថត
The biggest angles match|មុំធំៗត្រូវគ្នា
Map the shadows|គូសផែនទីស្រមោល
You outlined patches of shadow and left the details alone|អ្នកបានគូសជុំវិញស្រមោល ដោយមិនទាន់គូរលម្អិត
The shadow shapes are the same size as in the photo|រាងស្រមោលមានទំហំដូចក្នុងរូបថត
Mass in the shadows|ដាក់ដុំស្រមោល
Every shadow shape has some tone|រាងស្រមោលទាំងអស់មានពណ៌ស្រមោល
The tone is very light|ស្រមោលស្រាលខ្លាំង
Draw the real outline|គូសគែមពិត
Press harder where the edge meets shadow.|សង្កត់ខ្លាំងជាង ត្រង់គែមជួបស្រមោល។
The outline is made of several strokes|គែមបង្កើតពីការគូសច្រើនដង
Place the lines inside|ដាក់បន្ទាត់ខាងក្នុង
The main lines are darker than the plan|បន្ទាត់ចម្បងដិតជាងបន្ទាត់ព្រាង
Add the smaller lines|បន្ថែមបន្ទាត់តូចៗ
Small lines are lighter than the main ones|បន្ទាត់តូចស្រាលជាងបន្ទាត់ចម្បង
Let the ink dry, then erase the pencil underneath.|ទុកទឹកប៊ិចឱ្យស្ងួត រួចលុបខ្មៅដៃពីក្រោម។
Press the eraser over the plan until it is faint.|លុបបន្ទាត់ព្រាងរហូតដល់ស្រាល។
The plan is faint and the drawing is clean|បន្ទាត់ព្រាងស្រាល ហើយគំនូរស្អាត
Lay one flat shadow tone|ដាក់ស្រមោលស្មើមួយកម្រិត
Dot one even tone|ចុចចំណុចស្មើមួយកម្រិត
Every shadow shape is covered|រាងស្រមោលទាំងអស់ត្រូវបានដាក់ពេញ
The dots are evenly spaced|ចំណុចឃ្លាតស្មើគ្នា
The strokes all run the same way|ការគូសទាំងអស់ទៅទិសតែមួយ
Darken the core shadows|ធ្វើស្រមោលស្នូលឱ្យដិត
There are now two clear steps of dark|ឥឡូវមានកម្រិតងងឹតពីរច្បាស់
Bridge light and dark|ភ្ជាប់ពន្លឺ និងងងឹត
Half tones are lighter than every shadow|ស្រមោលពាក់កណ្ដាលស្រាលជាងស្រមោលទាំងអស់
Build up the darks|បង្កើនភាពងងឹត
Cross the hatching|គូសខ្វែងពីលើ
Model the form|បង្កើតមាឌរូប
The steps between tones are softer now|ការប្ដូរកម្រិតស្រមោលឥឡូវទន់ជាង
The short strokes follow the form|ការគូសខ្លីៗរត់តាមរាង
The lights are still clean paper|កន្លែងភ្លឺនៅតែជាក្រដាសស្អាត
Lay in the lights|ដាក់ពន្លឺ
The veil is thin and even|ស្រទាប់សស្ដើង និងស្មើ
White and dark never mix|ពណ៌ស និងងងឹតមិនលាយគ្នា
Place the darkest darks|ដាក់ចំណុចងងឹតបំផុត
Press firmly|សង្កត់ឱ្យខ្លាំង
The darkest spots are in the same places as in the photo|ចំណុចងងឹតបំផុតនៅកន្លែងដូចក្នុងរូបថត
There are only a few of them|មានតែពីរបីប៉ុណ្ណោះ
Pick out the brightest lights|រើសចំណុចភ្លឺបំផុត
One spot is brighter than all the others|មានចំណុចមួយភ្លឺជាងគេ
Add the lights|បន្ថែមពន្លឺ
Compare it with the photo one last time. Then sign it and write the date.|ប្រៀបធៀបនឹងរូបថតជាលើកចុងក្រោយ រួចចុះហត្ថលេខា និងសរសេរកាលបរិច្ឆេទ។
Check my drawing|ពិនិត្យគំនូរខ្ញុំ
Check your drawing|ពិនិត្យគំនូររបស់អ្នក
Check my writing|ពិនិត្យអក្សរខ្ញុំ
Check your writing|ពិនិត្យអក្សររបស់អ្នក
Photograph my drawing|ថតគំនូររបស់ខ្ញុំ
Photograph my writing|ថតអក្សររបស់ខ្ញុំ
Ask Claude for a second look|សុំឱ្យ Claude ពិនិត្យបន្ថែម
Looking at your drawing|កំពុងមើលគំនូររបស់អ្នក
Looking at your writing|កំពុងមើលអក្សររបស់អ្នក
A second look is not available here. The checklist still works.|មិនអាចពិនិត្យបន្ថែមនៅទីនេះទេ។ បញ្ជីផ្ទៀងផ្ទាត់នៅតែប្រើបាន។
No second look just now. The checklist still works.|ពេលនេះមិនអាចពិនិត្យបន្ថែមទេ។ បញ្ជីផ្ទៀងផ្ទាត់នៅតែប្រើបាន។
Save to My drawings|រក្សាទុកក្នុងគំនូររបស់ខ្ញុំ
Saved to My drawings.|បានរក្សាទុកក្នុងគំនូររបស់ខ្ញុំ។
Saving|កំពុងរក្សាទុក
Open My drawings|បើកគំនូររបស់ខ្ញុំ
Draw something else|គូររូបផ្សេង
Draw it again|គូរម្ដងទៀត
Draw it again another way|គូរម្ដងទៀតតាមរបៀបផ្សេង
Draw it again as a 15 minute study|គូរម្ដងទៀត ១៥ នាទី
Draw it again as a 40 minute drawing|គូរម្ដងទៀត ៤០ នាទី
Add a drawing|បន្ថែមគំនូរ
Add a note|បន្ថែមកំណត់ចំណាំ
Note for this drawing|កំណត់ចំណាំសម្រាប់គំនូរនេះ
Another photo|រូបថតផ្សេង
The photo you drew from|រូបថតដែលអ្នកគូរតាម
Using your own photo.|កំពុងប្រើរូបថតរបស់អ្នក។
This photo could not be loaded just now.|ពេលនេះមិនអាចផ្ទុករូបថតនេះបានទេ។
This photo was not kept by the browser.|កម្មវិធីរុករកមិនបានរក្សារូបថតនេះទេ។
That photo could not be read.|មិនអាចអានរូបថតនោះបានទេ។
Kept in this browser, on this device.|រក្សាទុកក្នុងកម្មវិធីរុករកលើឧបករណ៍នេះ។
Drawings you add are kept in this browser, on this device.|គំនូរដែលអ្នកបន្ថែម រក្សាទុកលើឧបករណ៍នេះ។
Ask Claude to find it|សុំឱ្យ Claude រកវា
Claude is looking at your photo|Claude កំពុងមើលរូបថតរបស់អ្នក
Claude is not available here.|Claude មិនអាចប្រើនៅទីនេះបានទេ។
One moment|សូមរង់ចាំបន្តិច
Improve your|ពង្រឹង
Improve your handwriting|ពង្រឹងអក្សរដៃរបស់អ្នក
Which word do you want to write?|តើអ្នកចង់សរសេរពាក្យអ្វី?
Which word?|ពាក្យអ្វី?
your name, or any word|ឈ្មោះអ្នក ឬពាក្យណាមួយ
Use the letters a to z.|ប្រើអក្សរ a ដល់ z។
What will you practice?|តើអ្នកចង់ហាត់អ្វី?
Which hand?|រចនាប័ទ្មអក្សរណា?
What will you write with?|តើអ្នកនឹងសរសេរដោយអ្វី?
Six things to practice|ប្រាំមួយចំណុចសម្រាប់ហាត់
Four calligraphy hands|អក្សរផ្ចង់បួនរចនាប័ទ្ម
Calligraphy|អក្សរផ្ចង់
Handwriting|អក្សរដៃ
Movement|ចលនាដៃ
Letter shapes|រាងអក្សរ
Size|ទំហំ
Spacing|គម្លាត
Slant|ភាពផ្អៀង
Joins|ការភ្ជាប់អក្សរ
Pick one thing to fix. Practice it on real paper, one step at a time.|ជ្រើសចំណុចមួយដើម្បីកែ។ ហាត់លើក្រដាសពិត ម្ដងមួយជំហាន។
Loosen up: push-pull strokes, ovals, arches|បន្ធូរដៃ៖ គូសចុះឡើង រាងពងក្រពើ និងខ្សែកោង
The few strokes every letter is built from|ការគូសមូលដ្ឋានដែលបង្កើតអក្សរទាំងអស់
Three heights, kept the same in every letter|កម្ពស់បីកម្រិត ឱ្យស្មើគ្នាគ្រប់អក្សរ
Even white between letters|ចន្លោះរវាងអក្សរស្មើគ្នា
Every downstroke leaning the same way|ការគូសចុះទាំងអស់ផ្អៀងទិសតែមួយ
Where to join letters, and where to lift|ពេលណាត្រូវភ្ជាប់អក្សរ ពេលណាត្រូវលើកប៊ិច
Four historic hands, with a broad pen or pencils|រចនាប័ទ្មប្រវត្តិសាស្ត្របួន ដោយប៊ិចក្បាលសំប៉ែត ឬខ្មៅដៃ
Italic|អក្សរទ្រេត
Renaissance Italy. Slanted, narrow, quick.|អ៊ីតាលីសម័យ Renaissance។ ផ្អៀង ស្ដើង និងសរសេរលឿន។
Round capitals of the fourth to eighth centuries.|អក្សរធំមូល ពីសតវត្សទី៤ ដល់ទី៨។
The upright, angular book hand of the late Middle Ages.|អក្សរត្រង់មានជ្រុង សម័យចុងយុគកណ្ដាល។
Where the exercises come from|ប្រភពនៃលំហាត់
To read next|អានបន្ត
Sign in|ចូលគណនី
Sign out|ចាកចេញពីគណនី
Sign out anyway|ចាកចេញទោះយ៉ាងណាក៏ដោយ
Account|គណនី
Your account|គណនីរបស់អ្នក
Signed in with|បានចូលដោយលេខ
Sign in with your phone number to keep your drawings and carry on with them on any phone, iPad or computer.|ចូលដោយលេខទូរស័ព្ទ ដើម្បីរក្សាទុកគំនូរ ហើយគូរបន្តលើទូរស័ព្ទ iPad ឬកុំព្យូទ័រណាក៏បាន។
Your phone number|លេខទូរស័ព្ទរបស់អ្នក
Country|ប្រទេស
Send the code|ផ្ញើលេខកូដ
Send it again|ផ្ញើម្ដងទៀត
Sending the code|កំពុងផ្ញើលេខកូដ
A message with a code is sent to this number. Google sends it and keeps the number to prevent abuse. Your drawings, photos and notes are saved in your account.|យើងនឹងផ្ញើសារមានលេខកូដទៅលេខនេះ។ Google ជាអ្នកផ្ញើ ហើយរក្សាលេខនេះទុក ដើម្បីការពារការប្រើប្រាស់ខុស។ គំនូរ រូបថត និងកំណត់ចំណាំរបស់អ្នក រក្សាទុកក្នុងគណនីរបស់អ្នក។
Type the six digits sent to|វាយលេខប្រាំមួយខ្ទង់ ដែលបានផ្ញើទៅ
The code|លេខកូដ
The code has six digits.|លេខកូដមានប្រាំមួយខ្ទង់។
Checking the code|កំពុងពិនិត្យលេខកូដ
A new code was sent.|បានផ្ញើលេខកូដថ្មីហើយ។
Change the number|ប្ដូរលេខ
You are signed in.|អ្នកបានចូលគណនីហើយ។
That phone number does not look right.|លេខទូរស័ព្ទនេះមិនត្រឹមត្រូវទេ។
That code is not right. Check the message and try again.|លេខកូដនេះមិនត្រូវទេ។ សូមមើលសារ ហើយសាកម្ដងទៀត។
That code is too old. Ask for a new one.|លេខកូដនេះហួសពេលហើយ។ សូមសុំលេខកូដថ្មី។
Too many tries. Wait a while, then try again.|អ្នកសាកច្រើនដងពេក។ សូមរង់ចាំបន្តិច រួចសាកម្ដងទៀត។
No more messages can be sent today. Try again tomorrow.|ថ្ងៃនេះមិនអាចផ្ញើសារបានទៀតទេ។ សូមសាកម្ដងទៀតថ្ងៃស្អែក។
There is no connection. Check the internet and try again.|គ្មានអ៊ីនធឺណិតទេ។ សូមពិនិត្យអ៊ីនធឺណិត ហើយសាកម្ដងទៀត។
This account has been closed.|គណនីនេះត្រូវបានបិទហើយ។
Messages cannot be sent from this app yet. Tell the person who runs it.|កម្មវិធីនេះមិនទាន់អាចផ្ញើសារបានទេ។ សូមប្រាប់អ្នកគ្រប់គ្រងកម្មវិធី។
That did not work. Try once more.|មិនបានសម្រេចទេ។ សូមសាកម្ដងទៀត។
Saving your work first|កំពុងរក្សាទុកស្នាដៃរបស់អ្នកជាមុនសិន
Some work is not in your account yet. It stays on this device, and is copied when you sign in here again.|ស្នាដៃខ្លះមិនទាន់ចូលក្នុងគណនីទេ។ វានៅលើឧបករណ៍នេះ ហើយនឹងចម្លងចូល ពេលអ្នកចូលគណនីនៅទីនេះម្ដងទៀត។
Saved to your account. Sign in with the same phone number to open it on another device.|បានរក្សាទុកក្នុងគណនីរបស់អ្នក។ ចូលដោយលេខទូរស័ព្ទដដែល ដើម្បីបើកលើឧបករណ៍ផ្សេង។
Kept on this device. It is copied to your account when you are back online.|រក្សាទុកលើឧបករណ៍នេះ។ វានឹងចម្លងចូលគណនី ពេលមានអ៊ីនធឺណិតវិញ។
Kept on this device only. Sign in to open it on another device.|រក្សាទុកតែលើឧបករណ៍នេះប៉ុណ្ណោះ។ ចូលគណនី ដើម្បីបើកលើឧបករណ៍ផ្សេង។
One drawing is still waiting to be copied to your account.|គំនូរមួយកំពុងរង់ចាំចម្លងចូលគណនីរបស់អ្នក។
Looking for drawings saved to your account.|កំពុងស្វែងរកគំនូរក្នុងគណនីរបស់អ្នក។
Your account could not be reached just now. The drawings kept on this device are shown.|ពេលនេះមិនអាចភ្ជាប់ទៅគណនីបានទេ។ នេះជាគំនូរដែលរក្សាទុកលើឧបករណ៍នេះ។
Nothing here yet. Finish a drawing, photograph it, and it is kept here next to its photo.|មិនទាន់មានអ្វីនៅទីនេះទេ។ គូរឱ្យចប់ ថតរូបវា ហើយវានឹងរក្សាទុកនៅទីនេះ ក្បែររូបថតគំរូ។
Each drawing is kept next to the photo it came from.|គំនូរនីមួយៗ រក្សាទុកក្បែររូបថតគំរូរបស់វា។
You went further on another device.|អ្នកបានគូរបន្តលើឧបករណ៍ផ្សេង។
Is this your work?|តើនេះជាស្នាដៃរបស់អ្នកមែនទេ?
There is work on this device that was done before you signed in. Add it to your account if it is yours.|មានស្នាដៃលើឧបករណ៍នេះ ដែលធ្វើមុនពេលអ្នកចូលគណនី។ បើវាជារបស់អ្នក សូមបញ្ចូលទៅក្នុងគណនីរបស់អ្នក។
Add it to my account|បញ្ចូលទៅគណនីខ្ញុំ
It is not mine|មិនមែនរបស់ខ្ញុំទេ
1 drawing|គំនូរ ១
1 lesson in progress|មេរៀន ១ កំពុងគូរ
1 drawing, 1 lesson in progress|គំនូរ ១ និងមេរៀន ១ កំពុងគូរ
Main|ម៉ឺនុយមេ
Save a backup|រក្សាទុកឯកសារបម្រុង
Open a backup|បើកឯកសារបម្រុង
Save the file|រក្សាទុកឯកសារ
Putting your work in one file|កំពុងដាក់ស្នាដៃរបស់អ្នកក្នុងឯកសារតែមួយ
Keep this file somewhere safe, or send it to your other device and open it there from My drawings.|រក្សាឯកសារនេះឱ្យបានល្អ ឬផ្ញើវាទៅឧបករណ៍ផ្សេងរបស់អ្នក រួចបើកវានៅទីនោះ ក្នុងទំព័រ គំនូររបស់ខ្ញុំ។
Some photos are no longer on this device, so they are not in this backup.|រូបថតខ្លះលែងមានលើឧបករណ៍នេះហើយ ដូច្នេះវាមិននៅក្នុងឯកសារបម្រុងនេះទេ។
The backup was saved.|បានរក្សាទុកឯកសារបម្រុងហើយ។
The backup could not be made. Try once more.|មិនអាចបង្កើតឯកសារបម្រុងបានទេ។ សូមសាកម្ដងទៀត។
1 drawing was added.|បានបន្ថែមគំនូរ ១។
Your lesson is here.|មេរៀនរបស់អ្នកនៅទីនេះហើយ។
Everything in this backup is already here.|អ្វីៗក្នុងឯកសារបម្រុងនេះ មាននៅទីនេះរួចហើយ។
That file is not a backup from this app.|ឯកសារនេះមិនមែនជាឯកសារបម្រុងរបស់កម្មវិធីនេះទេ។
This device has no room for all of it. Free some space, then open the backup again.|ឧបករណ៍នេះមិនមានកន្លែងគ្រប់គ្រាន់ទេ។ សូមលុបអ្វីខ្លះចេញ រួចបើកឯកសារបម្រុងម្ដងទៀត។
Keep your work safe on this device.|រក្សាស្នាដៃរបស់អ្នកឱ្យមានសុវត្ថិភាពលើឧបករណ៍នេះ។
Press Share in Safari, then Add to Home Screen, and always open the app from there.|ក្នុង Safari ចុច Share រួចចុច Add to Home Screen ហើយបើកកម្មវិធីពីទីនោះជានិច្ច។
Work you have already done does not move by itself. Save a backup first, then open it in the new app.|ស្នាដៃដែលអ្នកបានធ្វើរួច មិនផ្លាស់ទៅដោយខ្លួនឯងទេ។ សូមរក្សាទុកឯកសារបម្រុងជាមុនសិន រួចបើកវាក្នុងកម្មវិធីថ្មី។
I have done it|ខ្ញុំធ្វើរួចហើយ
`.split('\n').forEach(function (l) { var i = l.indexOf('|'); if (i > 0) D[l.slice(0, i)] = l.slice(i + 1); });
var digits = function (n) { return String(n).replace(/\d/g, function (d) { return '០១២៣៤៥៦៧៨៩'[d]; }); };
/* the word a lesson is called by, from the word its sentences use */
var NOUN = { head: 'Person', figure: 'Portrait' };
function thing(n) { return tr(NOUN[n] || n.charAt(0).toUpperCase() + n.slice(1)) || n; }
var P = [
  [/^Carry on with your photo, step (\d+)$/, function (m) { return 'គូររូបថតរបស់អ្នកបន្ត ជំហានទី ' + digits(m[1]); }],
  [/^Carry on with the (.+), step (\d+)$/, function (m) { return 'គូរ' + thing(m[1]) + 'បន្ត ជំហានទី ' + digits(m[2]); }],
  [/^Carry on with (.+), step (\d+)$/, function (m) { return 'សរសេរបន្ត ជំហានទី ' + digits(m[2]); }],
  [/^My drawings \((\d+)\)$/, function (m) { return tr('My drawings') + ' (' + digits(m[1]) + ')'; }],
  [/^(\d+) drawings were added\.$/, function (m) { return 'បានបន្ថែមគំនូរ ' + digits(m[1]) + '។'; }],
  [/^Send it again in (\d+)$/, function (m) { return 'ផ្ញើម្ដងទៀតក្នុង ' + digits(m[1]) + ' វិនាទី'; }],
  [/^(\d+) drawings(, 1 lesson in progress)?$/, function (m) { return 'គំនូរ ' + digits(m[1]) + (m[2] ? ' និងមេរៀន ១ កំពុងគូរ' : ''); }],
  [/^(\d+) drawings are still waiting to be copied to your account\.$/, function (m) { return 'គំនូរ ' + digits(m[1]) + ' កំពុងរង់ចាំចម្លងចូលគណនីរបស់អ្នក។'; }],
  [/^Step (\d+) of (\d+)$/, function (m) { return 'ជំហានទី ' + digits(m[1]) + ' នៃ ' + digits(m[2]); }],
  [/^(\d+) minutes$/, function (m) { return digits(m[1]) + ' នាទី'; }],
  [/^(\d+) min$/, function (m) { return digits(m[1]) + ' នាទី'; }],
  [/^(\d)\. (.+)$/, function (m) { return D[m[2]] && digits(m[1]) + '. ' + D[m[2]]; }],
  [/^Next: (.+)$/, function (m) { return 'បន្ទាប់៖ ' + (tr(m[1]) || m[1]); }],
  [/^Use a photo of (.+)$/, function (m) { return 'ប្រើរូបថត ' + m[1]; }]
];
function tr(s) {
  if (lang !== 'km' || !s) return null;
  var t = String(s).replace(/\s+/g, ' ').trim(), i, m, r;
  if (!t) return null;
  if (D[t]) return D[t];
  for (i = 0; i < P.length; i++) if ((m = t.match(P[i][0])) && (r = P[i][1](m))) return r;
  /* a paragraph made of several sentences: only when every one of them is known */
  var parts = t.match(/[^.?]+[.?](?= |$)/g);
  if (parts && parts.length > 1 && parts.join('') === t) { r = parts.map(function (p) { return D[p.trim()]; }); if (r.every(Boolean)) return r.join(' '); }
  return null;
}
G.KM = { lang: lang, tr: tr };
if (typeof document === 'undefined') return;
var ATTR = ['aria-label', 'placeholder', 'title', 'alt'];
function textNode(n) { var k = tr(n.nodeValue); if (k && k !== n.nodeValue) n.nodeValue = k; }
function attrs(e) { ATTR.forEach(function (a) { var v = e.getAttribute && e.getAttribute(a), k = v && tr(v); if (k && k !== v) e.setAttribute(a, k); }); }
function walk(n) {
  if (n.nodeType === 3) return textNode(n);
  if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.tagName)) return;
  attrs(n); for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
}
function toggle() {
  var b = document.createElement('button');
  b.type = 'button'; b.id = 'lang'; b.textContent = lang === 'km' ? 'English' : 'ខ្មែរ';
  b.onclick = function () { try { localStorage.setItem('da.lang', lang === 'km' ? 'en' : 'km'); } catch (e) {} location.reload(); };
  document.body.appendChild(b);
}
toggle();
if (lang === 'km') {
  document.documentElement.lang = 'km'; document.documentElement.classList.add('km');
  new MutationObserver(function (ms) { ms.forEach(function (m) {
    if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') textNode(m.target); else attrs(m.target);
  }); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
  walk(document.body);
}
})(typeof window !== 'undefined' ? window : self);
