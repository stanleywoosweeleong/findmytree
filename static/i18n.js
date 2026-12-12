// Languages: English, Bahasa Melayu, Chinese (Simplified) and Tamil.
// Covers the app's frame (navigation, dashboard, sync bar, account), the Help
// guide, Settings and About & privacy. Forms, tree pages and staff tools are
// still English. Translations were drafted by machine and should be reviewed by
// native speakers before wide release.
(function(){
const LANGS={en:{name:'English',html:'en'},ms:{name:'Bahasa Melayu',html:'ms'},zh:{name:'中文',html:'zh-Hans'},ta:{name:'தமிழ்',html:'ta'}};
const S={
en:{
 'mine.badge.ok':'All your plantings are acknowledged and well','mine.badge.wait':'Waiting for acknowledgement, or a tree to monitor','mine.badge.act':'A planting could not be verified, or a tree needs attention','nav.trees':'Tree explorer','nav.trees.short':'Trees','nav.reports':'Report inbox','nav.reports.short':'Inbox','nav.mine':'My trees','nav.mine.short':'My trees',
 'nav.verify':'Plantings to verify','nav.verify.short':'Verify','nav.staff':'Staff approvals','nav.staff.short':'Staff','nav.feedback':'Feedback','nav.feedback.short':'Feedback','nav.manage':'Manage','nav.help':'Help','nav.settings':'Settings',
 'brand.tag':'GROWING A LIVING RECORD','side.workspace':'COMMUNITY & COUNCIL TREE MAP','side.noteTitle':'Better care starts with knowing your trees.','side.noteText':'One shared record. From the first planting to the next inspection.','side.pilot':'Pilot workspace · Malaysia',
 'head.eyebrow':'OUR URBAN FOREST','head.title':'Every tree, a living record.','head.sub':'Find, document and care for trees across your communities.',
 'act.report':'Report a concern','act.report.short':'Report','act.plant':'Plant a tree','act.plant.short':'Plant','act.register':'Register a tree','act.register.short':'Register',
 'stat.total':'REGISTERED TREES','stat.total.short':'TREES','stat.healthy':'HEALTHY','stat.attention':'NEEDS ATTENTION','stat.attention.short':'ATTENTION','stat.districts':'DISTRICTS COVERED','stat.districts.short':'DISTRICTS',
 'stat.totalNote':'Building the inventory, together','stat.hidden':'+{n} hidden from the public','stat.healthyNote':'Growing well','stat.attentionNote':'Follow-up recommended','stat.districtsNote':'A connected view of local trees','stat.show':'Show these trees',
 'count.tree':'{n} tree','count.trees':'{n} trees','count.report':'{n} report','count.reports':'{n} reports','count.claim':'{n} claim','count.claims':'{n} claims',
 'search':'Search tree name, road, town or ID…','search.short':'Search trees…','search.label':'Search trees','filter.district':'All districts','filter.condition':'All conditions','filter.districtLabel':'Filter district','filter.conditionLabel':'Filter condition',
 'cond.Healthy':'Healthy','cond.Monitor':'Monitor','cond.Needs attention':'Needs attention','cond.attention':'Monitor or needs attention','cond.Dead / removed':'Dead / removed',
 'locate':'◎ Use my location','locate.hint':'Find trees near you. Location is used only when you ask. District lookup: OpenStreetMap.','map.fallback':'Map unavailable? You can still register using coordinates and a road name.','map.photos':'GPS finds the area. Photos confirm the tree.',
 'foot.tagline':'Built for the people who care for our urban forest. No physical tags required.','version':'Version {v}',
 'sync.online':'Online','sync.offline':'Offline','sync.allSynced':'All saved records synced','sync.allSynced.short':'All synced','sync.waiting':'{n} waiting to upload','sync.waiting.short':'{n} to upload','sync.syncing':'Syncing…',
 'sync.status':'Sync status','sync.status.short':'Status','sync.now':'Sync now','sync.refresh':'Refresh records','sync.refreshed':'Records refreshed.',
 'sync.helpReady':'Ready for offline recording. Reopen this page to resume uploads; keep browser data.','sync.helpPrepare':'Open online once to prepare offline use. Maps need internet; GPS and photos can be recorded offline.','sync.helpSignIn':'{n} saved record(s) need the original staff account. Sign in again to resume.',
 'acct.signIn':'Sign in with Google','acct.signIn.short':'Sign in','acct.signedIn':'Signed in','acct.signedInLabel':'Signed in: account and sign out','acct.admin':'Administrator','acct.staff':'Council staff','acct.mapper':'Tree mapper','acct.guest':'Map trees with us','acct.guestHint':'Sign in with Google to map trees. Anyone can report a concern without signing in.','acct.signedInHint':'Signed in','acct.box':'Account','council.added':'{name} added and chosen. Tap Assign responsible council to save.',
 'mine.signIn':'Sign in with Google to see the trees you planted.','plant.signIn':'Sign in with Google to claim a tree you planted.',
 'update.ready':'A new version of FindMyTree is ready.','update.refresh':'Refresh','update.dismiss':'Dismiss update notice','close':'Close dialog',
 'manage.title':'Manage','manage.intro':'Your council and administrator tasks.',
 'help.title':'Help','help.intro':'FindMyTree is a shared map of trees. Anyone can look up trees and report a problem. Sign in with Google to add trees and keep their records up to date.',
 'help.feedback':'Send feedback','help.feedbackIntro':'Something confusing or not working? Tell us.','help.about':'About & privacy',
 'help.sections':[
  ['Find a tree','Open <b>Trees</b>. Search by the tree’s name, road, town or ID, or filter by district and condition. Tap a dashboard card to list those trees. Tap <b>Use my location</b> to see trees near you. On a phone, swipe along the left or right edge of the map to scroll the page; swipe in the middle to move the map.'],
  ['Report a problem with a tree','Tap <b>Report</b>, or <b>Report a problem</b> on a tree’s page. You do not need to sign in. Add the place, what is wrong and a photo if you can. The council that looks after the tree, or a FindMyTree administrator, handles it. If a tree is an immediate danger, call 999 or your local council.'],
  ['Register a tree','Sign in with Google, stand next to the tree and tap <b>Register</b>. The app finds your location and fills in the address. Choose the tree’s condition and photograph the tree and its surroundings. Everything else is optional.'],
  ['Plant a tree and get a certificate','After planting, tap <b>Plant</b> beside the tree. Give the tree a nickname, your name for the certificate and the planting date. A photo and phone GPS accurate to 30 m are needed. Once the council or an administrator acknowledges it, your digital certificate appears in <b>My trees</b>. Only you can see it.'],
  ['Follow your tree as it grows','Open <b>My trees</b> and tap your tree. Its <b>Growth timeline</b> shows the planting, every check-up and the tree’s age, with photos side by side. Add an observation once or twice a year, taking the photo from the same spot.'],
  ['No signal?','You can register trees, add observations and report problems without a connection. They are saved on your phone and upload when you are back online. The bar at the top shows what is waiting. Do not clear your browser data until it says <b>All synced</b>.'],
  ['For council staff and administrators','<b>Manage</b> holds your work: the <b>Report inbox</b> (mark reports Acknowledged, then Resolved), <b>Plantings to verify</b>, and for administrators, <b>Staff approvals</b>. On a computer these are in the side menu.'],
  ['Settings','Choose the language, light or dark mode and a larger text size. Settings are saved on this device.']],
 'about.sections':[
  ['This is a pilot','Features may change and test records may be removed. For immediate danger from a tree, call 999 or your local council.'],
  ['What it is','A shared map of trees in Malaysia. Anyone can report a concern about a tree. Anyone signed in with Google can map trees and add observations. Councils that join look after their own trees and reports; other reports are handled by FindMyTree administrators.'],
  ['What is public','Tree records — location, address, species, condition and photos — and community observations. Each tree also shows a short summary of its reports: the problem, date, status and who handles it.'],
  ['Plantings','If you claim a tree you planted, your name and certificate are visible only to you and FindMyTree administrators (and the council checking the claim). Everyone else sees the tree’s nickname and “Planted by a community member”.'],
  ['How long we keep things','Records hidden by an administrator are deleted 30 days later. Photos and descriptions of resolved reports are removed after 90 days. Feedback is deleted after one year.'],
  ['What stays private','Report descriptions and photos (seen only by the responsible council and FindMyTree administrators), council inspection notes, feedback you send, and your Google name and email. Your name and email are never shown on the records you add.'],
  ['Location and maps','Your phone’s location is used only when you tap Use my location or start registering a tree. To suggest an address, the pin’s coordinates are sent to OpenStreetMap’s Nominatim service. Map images come from OpenStreetMap.'],
  ['Spam check','If you send a report or feedback without signing in, Cloudflare Turnstile may run a quick check that you are a person. It sees your device and connection details, not what you write. Your connection address is kept only as a one-way fingerprint for the hourly limits and deleted after a day.'],
  ['Photos','Photograph the tree and its surroundings. Avoid people, faces, vehicle number plates and the inside of homes.'],
  ['Saved on this device','Records saved without a connection stay in this browser until they upload. Do not clear browser data until All synced appears.']],
 'push.ask':'Get an alert on this phone when a report arrives.','push.askIphone':'For alerts on this iPhone, add FindMyTree to the Home Screen: Share → Add to Home Screen.','push.later':'Not now','push.title':'Notifications','push.on':'Notifications are on for this device.','push.off':'Notifications are off for this device.','push.turnOn':'Turn on notifications','push.turnOff':'Turn off notifications','push.done':'Notifications are on for this device.','push.stopped':'Notifications are off for this device.','push.blocked':'Notifications are blocked for FindMyTree. Allow them in your browser or phone settings, then come back here.','push.iphone':'On iPhone, notifications need FindMyTree on the Home Screen (iOS 16.4 or later): tap Share → Add to Home Screen, open FindMyTree from there, then turn them on here.','push.unsupported':'This browser cannot show notifications. Try Chrome, Edge or Firefox.','push.admin':'You will be alerted to new reports without a council and to new feedback.','push.staff':'You will be alerted when a report reaches your council.','push.failed':'Could not turn on notifications. Check your connection and try again.','push.missing':'That report is no longer in your inbox.','set.title':'Settings','set.language':'Language','set.theme':'Appearance','set.light':'Light','set.dark':'Dark','set.auto':'Match phone','set.size':'Text size','set.normal':'Standard','set.large':'Large','set.xl':'Extra large','set.saved':'Saved on this device.',
 'set.partial':'',
 'fb.title':'Send feedback','fb.hint':'Tell us what worked, what was confusing or what went wrong. Only FindMyTree administrators read this.','fb.message':'Your feedback','fb.placeholder':'What were you trying to do, and what happened?','fb.contact':'Phone or email (optional, if you would like a reply)','fb.send':'Send feedback','fb.signedIn':'You are signed in, so the FindMyTree team knows who sent this and can reply to your Google email.','fb.offline':'Sending feedback needs a connection. Please try again when you are online.','fb.thanks':'Thank you — your feedback was sent.'
},
ms:{
 'mine.badge.ok':'Semua penanaman anda telah diakui dan sihat','mine.badge.wait':'Menunggu pengakuan, atau pokok perlu dipantau','mine.badge.act':'Penanaman tidak dapat disahkan, atau pokok perlu perhatian','nav.trees':'Peneroka pokok','nav.trees.short':'Pokok','nav.reports':'Peti laporan','nav.reports.short':'Laporan','nav.mine':'Pokok saya','nav.mine.short':'Pokok saya',
 'nav.verify':'Penanaman untuk disahkan','nav.verify.short':'Sahkan','nav.staff':'Kelulusan kakitangan','nav.staff.short':'Staf','nav.feedback':'Maklum balas','nav.feedback.short':'Maklum balas','nav.manage':'Urus','nav.help':'Bantuan','nav.settings':'Tetapan',
 'brand.tag':'MEMBINA REKOD HIDUP','side.workspace':'PETA POKOK KOMUNITI & PBT','side.noteTitle':'Penjagaan yang lebih baik bermula dengan mengenali pokok anda.','side.noteText':'Satu rekod bersama. Dari penanaman pertama hingga pemeriksaan seterusnya.','side.pilot':'Ruang kerja perintis · Malaysia',
 'head.eyebrow':'HUTAN BANDAR KITA','head.title':'Setiap pokok, satu rekod hidup.','head.sub':'Cari, rekod dan jaga pokok di seluruh komuniti anda.',
 'act.report':'Laporkan masalah','act.report.short':'Lapor','act.plant':'Tanam pokok','act.plant.short':'Tanam','act.register':'Daftar pokok','act.register.short':'Daftar',
 'stat.total':'POKOK BERDAFTAR','stat.total.short':'POKOK','stat.healthy':'SIHAT','stat.attention':'PERLU PERHATIAN','stat.attention.short':'PERHATIAN','stat.districts':'DAERAH DILIPUTI','stat.districts.short':'DAERAH',
 'stat.totalNote':'Membina inventori bersama-sama','stat.hidden':'+{n} disembunyikan daripada umum','stat.healthyNote':'Tumbuh dengan baik','stat.attentionNote':'Susulan disyorkan','stat.districtsNote':'Gambaran menyeluruh pokok tempatan','stat.show':'Tunjukkan pokok ini',
 'count.tree':'{n} pokok','count.trees':'{n} pokok','count.report':'{n} laporan','count.reports':'{n} laporan','count.claim':'{n} tuntutan','count.claims':'{n} tuntutan',
 'search':'Cari nama pokok, jalan, bandar atau ID…','search.short':'Cari pokok…','search.label':'Cari pokok','filter.district':'Semua daerah','filter.condition':'Semua keadaan','filter.districtLabel':'Tapis daerah','filter.conditionLabel':'Tapis keadaan',
 'cond.Healthy':'Sihat','cond.Monitor':'Pantau','cond.Needs attention':'Perlu perhatian','cond.attention':'Pantau atau perlu perhatian','cond.Dead / removed':'Mati / dibuang',
 'locate':'◎ Guna lokasi saya','locate.hint':'Cari pokok berhampiran anda. Lokasi hanya digunakan apabila anda minta. Carian daerah: OpenStreetMap.','map.fallback':'Peta tidak tersedia? Anda masih boleh mendaftar menggunakan koordinat dan nama jalan.','map.photos':'GPS mencari kawasan. Foto mengesahkan pokok.',
 'foot.tagline':'Dibina untuk mereka yang menjaga hutan bandar kita. Tiada tag fizikal diperlukan.','version':'Versi {v}',
 'sync.online':'Dalam talian','sync.offline':'Luar talian','sync.allSynced':'Semua rekod tersimpan telah diselaraskan','sync.allSynced.short':'Semua diselaraskan','sync.waiting':'{n} menunggu untuk dimuat naik','sync.waiting.short':'{n} untuk dimuat naik','sync.syncing':'Menyelaraskan…',
 'sync.status':'Status penyelarasan','sync.status.short':'Status','sync.now':'Selaraskan','sync.refresh':'Muat semula rekod','sync.refreshed':'Rekod dimuat semula.',
 'sync.helpReady':'Sedia untuk merekod tanpa talian. Buka semula halaman ini untuk menyambung muat naik; jangan padam data pelayar.','sync.helpPrepare':'Buka dalam talian sekali untuk bersedia menggunakan tanpa talian. Peta memerlukan internet; GPS dan foto boleh direkod tanpa talian.','sync.helpSignIn':'{n} rekod tersimpan memerlukan akaun kakitangan asal. Log masuk semula untuk menyambung.',
 'acct.signIn':'Log masuk dengan Google','acct.signIn.short':'Log masuk','acct.signedIn':'Sudah log masuk','acct.signedInLabel':'Sudah log masuk: akaun dan log keluar','acct.admin':'Pentadbir','acct.staff':'Kakitangan PBT','acct.mapper':'Pemeta pokok','acct.guest':'Petakan pokok bersama kami','acct.guestHint':'Log masuk dengan Google untuk memetakan pokok. Sesiapa sahaja boleh melaporkan masalah tanpa log masuk.','acct.signedInHint':'Sudah log masuk','acct.box':'Akaun','council.added':'{name} ditambah dan dipilih. Ketik Assign responsible council untuk menyimpan.',
 'mine.signIn':'Log masuk dengan Google untuk melihat pokok yang anda tanam.','plant.signIn':'Log masuk dengan Google untuk menuntut pokok yang anda tanam.',
 'update.ready':'Versi baharu FindMyTree sudah sedia.','update.refresh':'Muat semula','update.dismiss':'Tutup notis kemas kini','close':'Tutup',
 'manage.title':'Urus','manage.intro':'Tugasan PBT dan pentadbir anda.',
 'help.title':'Bantuan','help.intro':'FindMyTree ialah peta pokok bersama. Sesiapa sahaja boleh mencari pokok dan melaporkan masalah. Log masuk dengan Google untuk menambah pokok dan mengemas kini rekodnya.',
 'help.feedback':'Hantar maklum balas','help.feedbackIntro':'Ada yang mengelirukan atau tidak berfungsi? Beritahu kami.','help.about':'Perihal & privasi',
 'help.sections':[
  ['Cari pokok','Buka <b>Pokok</b>. Cari mengikut nama pokok, jalan, bandar atau ID, atau tapis mengikut daerah dan keadaan. Ketik kad papan pemuka untuk menyenaraikan pokok tersebut. Ketik <b>Guna lokasi saya</b> untuk melihat pokok berhampiran. Pada telefon, leret di sepanjang tepi kiri atau kanan peta untuk menatal halaman; leret di tengah untuk menggerakkan peta.'],
  ['Laporkan masalah pokok','Ketik <b>Lapor</b>, atau <b>Report a problem</b> pada halaman pokok. Anda tidak perlu log masuk. Nyatakan lokasi, masalahnya dan foto jika boleh. PBT yang menjaga pokok itu, atau pentadbir FindMyTree, akan mengendalikannya. Jika pokok membahayakan serta-merta, hubungi 999 atau PBT anda.'],
  ['Daftar pokok','Log masuk dengan Google, berdiri di sebelah pokok dan ketik <b>Daftar</b>. Aplikasi mencari lokasi anda dan mengisi alamat. Pilih keadaan pokok dan ambil foto pokok serta sekelilingnya. Selebihnya adalah pilihan.'],
  ['Tanam pokok dan dapatkan sijil','Selepas menanam, ketik <b>Tanam</b> di sebelah pokok. Beri pokok nama timangan, nama anda untuk sijil dan tarikh penanaman. Foto dan GPS telefon dengan ketepatan 30 m diperlukan. Apabila PBT atau pentadbir mengakuinya, sijil digital anda muncul dalam <b>Pokok saya</b>. Hanya anda boleh melihatnya.'],
  ['Ikuti pertumbuhan pokok anda','Buka <b>Pokok saya</b> dan ketik pokok anda. <b>Garis masa pertumbuhan</b> menunjukkan penanaman, setiap pemeriksaan dan umur pokok, dengan foto bersebelahan. Tambah pemerhatian sekali atau dua kali setahun, ambil foto dari tempat yang sama.'],
  ['Tiada isyarat?','Anda boleh mendaftar pokok, menambah pemerhatian dan melaporkan masalah tanpa sambungan. Semuanya disimpan dalam telefon dan dimuat naik apabila kembali dalam talian. Bar di atas menunjukkan apa yang menunggu. Jangan padam data pelayar sehingga tertera <b>Semua diselaraskan</b>.'],
  ['Untuk kakitangan PBT dan pentadbir','<b>Urus</b> mengandungi tugasan anda: <b>Peti laporan</b> (tandakan laporan Acknowledged, kemudian Resolved), <b>Penanaman untuk disahkan</b>, dan bagi pentadbir, <b>Kelulusan kakitangan</b>. Pada komputer, semua ini ada di menu sisi.'],
  ['Tetapan','Pilih bahasa, mod cerah atau gelap dan saiz teks yang lebih besar. Tetapan disimpan pada peranti ini.']],
 'about.sections':[
  ['Ini projek perintis','Ciri boleh berubah dan rekod ujian mungkin dipadam. Untuk bahaya segera daripada pokok, hubungi 999 atau PBT anda.'],
  ['Apakah ini','Peta pokok bersama di Malaysia. Sesiapa sahaja boleh melaporkan masalah pokok. Sesiapa yang log masuk dengan Google boleh memetakan pokok dan menambah pemerhatian. PBT yang menyertai menjaga pokok dan laporan mereka sendiri; laporan lain dikendalikan oleh pentadbir FindMyTree.'],
  ['Apa yang umum','Rekod pokok — lokasi, alamat, spesies, keadaan dan foto — serta pemerhatian komuniti. Setiap pokok juga menunjukkan ringkasan laporannya: masalah, tarikh, status dan siapa yang mengendalikannya.'],
  ['Penanaman','Jika anda menuntut pokok yang anda tanam, nama dan sijil anda hanya boleh dilihat oleh anda dan pentadbir FindMyTree (serta PBT yang menyemak tuntutan). Orang lain hanya melihat nama timangan pokok dan “Ditanam oleh ahli komuniti”.'],
  ['Berapa lama kami simpan','Rekod yang disembunyikan oleh pentadbir dipadam 30 hari kemudian. Foto dan keterangan laporan yang selesai dibuang selepas 90 hari. Maklum balas dipadam selepas setahun.'],
  ['Apa yang kekal peribadi','Keterangan dan foto laporan (hanya dilihat oleh PBT berkenaan dan pentadbir FindMyTree), nota pemeriksaan PBT, maklum balas anda, serta nama dan e-mel Google anda. Nama dan e-mel anda tidak pernah dipaparkan pada rekod yang anda tambah.'],
  ['Lokasi dan peta','Lokasi telefon anda hanya digunakan apabila anda mengetik Guna lokasi saya atau mula mendaftar pokok. Untuk mencadangkan alamat, koordinat pin dihantar ke perkhidmatan Nominatim OpenStreetMap. Imej peta datang daripada OpenStreetMap.'],
  ['Semakan spam','Jika anda menghantar laporan atau maklum balas tanpa log masuk, Cloudflare Turnstile mungkin menjalankan semakan ringkas bahawa anda seorang manusia. Ia melihat butiran peranti dan sambungan anda, bukan apa yang anda tulis. Alamat sambungan anda hanya disimpan sebagai cap jari sehala untuk had sejam dan dipadam selepas sehari.'],
  ['Foto','Ambil foto pokok dan sekelilingnya. Elakkan orang, wajah, nombor plat kenderaan dan bahagian dalam rumah.'],
  ['Disimpan pada peranti ini','Rekod yang disimpan tanpa sambungan kekal dalam pelayar ini sehingga dimuat naik. Jangan padam data pelayar sehingga Semua diselaraskan dipaparkan.']],
 'push.ask':'Terima makluman di telefon ini apabila aduan diterima.','push.askIphone':'Untuk makluman di iPhone ini, tambah FindMyTree ke Skrin Utama: Kongsi → Tambah ke Skrin Utama.','push.later':'Bukan sekarang','push.title':'Pemberitahuan','push.on':'Pemberitahuan dihidupkan untuk peranti ini.','push.off':'Pemberitahuan dimatikan untuk peranti ini.','push.turnOn':'Hidupkan pemberitahuan','push.turnOff':'Matikan pemberitahuan','push.done':'Pemberitahuan dihidupkan untuk peranti ini.','push.stopped':'Pemberitahuan dimatikan untuk peranti ini.','push.blocked':'Pemberitahuan disekat untuk FindMyTree. Benarkan dalam tetapan pelayar atau telefon, kemudian kembali ke sini.','push.iphone':'Pada iPhone, pemberitahuan memerlukan FindMyTree di Skrin Utama (iOS 16.4 atau lebih baharu): ketik Kongsi → Tambah ke Skrin Utama, buka FindMyTree dari situ, kemudian hidupkan di sini.','push.unsupported':'Pelayar ini tidak dapat memaparkan pemberitahuan. Cuba Chrome, Edge atau Firefox.','push.admin':'Anda akan dimaklumkan tentang laporan baharu tanpa PBT dan maklum balas baharu.','push.staff':'Anda akan dimaklumkan apabila laporan sampai kepada PBT anda.','push.failed':'Tidak dapat menghidupkan pemberitahuan. Semak sambungan anda dan cuba lagi.','push.missing':'Laporan itu tiada lagi dalam peti masuk anda.','set.title':'Tetapan','set.language':'Bahasa','set.theme':'Paparan','set.light':'Cerah','set.dark':'Gelap','set.auto':'Ikut telefon','set.size':'Saiz teks','set.normal':'Biasa','set.large':'Besar','set.xl':'Sangat besar','set.saved':'Disimpan pada peranti ini.',
 'set.partial':'Sesetengah skrin — borang, butiran pokok dan alat kakitangan — masih dalam bahasa Inggeris sementara terjemahan disiapkan.',
 'fb.title':'Hantar maklum balas','fb.hint':'Beritahu kami apa yang berfungsi, apa yang mengelirukan atau apa yang tidak kena. Hanya pentadbir FindMyTree membaca ini.','fb.message':'Maklum balas anda','fb.placeholder':'Apa yang anda cuba lakukan, dan apa yang berlaku?','fb.contact':'Telefon atau e-mel (pilihan, jika mahu balasan)','fb.send':'Hantar maklum balas','fb.signedIn':'Anda sudah log masuk, jadi pasukan FindMyTree tahu siapa yang menghantar ini dan boleh membalas ke e-mel Google anda.','fb.offline':'Menghantar maklum balas memerlukan sambungan. Sila cuba lagi apabila dalam talian.','fb.thanks':'Terima kasih — maklum balas anda telah dihantar.'
},
zh:{
 'mine.badge.ok':'你种植的树都已确认且状况良好','mine.badge.wait':'等待确认，或有树需要观察','mine.badge.act':'有种植未能核实，或有树需要处理','nav.trees':'树木浏览','nav.trees.short':'树木','nav.reports':'报告收件箱','nav.reports.short':'收件箱','nav.mine':'我的树','nav.mine.short':'我的树',
 'nav.verify':'待核实的种植','nav.verify.short':'核实','nav.staff':'职员审批','nav.staff.short':'职员','nav.feedback':'反馈','nav.feedback.short':'反馈','nav.manage':'管理','nav.help':'帮助','nav.settings':'设置',
 'brand.tag':'成长中的活记录','side.workspace':'社区与地方政府树木地图','side.noteTitle':'了解你的树，才能更好地照顾它们。','side.noteText':'一份共享记录，从第一次种植到下一次检查。','side.pilot':'试点工作区 · 马来西亚',
 'head.eyebrow':'我们的城市森林','head.title':'每一棵树，都是一份活的记录。','head.sub':'在你的社区中寻找、记录和照顾树木。',
 'act.report':'报告问题','act.report.short':'报告','act.plant':'种一棵树','act.plant.short':'种树','act.register':'登记树木','act.register.short':'登记',
 'stat.total':'已登记树木','stat.total.short':'树木','stat.healthy':'健康','stat.attention':'需要关注','stat.attention.short':'关注','stat.districts':'覆盖地区','stat.districts.short':'地区',
 'stat.totalNote':'一起建立树木清单','stat.hidden':'另有 {n} 棵对公众隐藏','stat.healthyNote':'生长良好','stat.attentionNote':'建议跟进','stat.districtsNote':'本地树木的整体视图','stat.show':'显示这些树',
 'count.tree':'{n} 棵树','count.trees':'{n} 棵树','count.report':'{n} 份报告','count.reports':'{n} 份报告','count.claim':'{n} 项申请','count.claims':'{n} 项申请',
 'search':'搜索树名、道路、城镇或编号…','search.short':'搜索树木…','search.label':'搜索树木','filter.district':'所有地区','filter.condition':'所有状况','filter.districtLabel':'按地区筛选','filter.conditionLabel':'按状况筛选',
 'cond.Healthy':'健康','cond.Monitor':'观察','cond.Needs attention':'需要关注','cond.attention':'观察或需要关注','cond.Dead / removed':'枯死 / 已移除',
 'locate':'◎ 使用我的位置','locate.hint':'查找你附近的树。只有在你要求时才使用位置。地区查询：OpenStreetMap。','map.fallback':'地图无法显示？你仍可以用坐标和路名登记。','map.photos':'GPS 找到区域，照片确认树木。',
 'foot.tagline':'为照顾我们城市森林的人而建。无需实体标签。','version':'版本 {v}',
 'sync.online':'在线','sync.offline':'离线','sync.allSynced':'所有保存的记录已同步','sync.allSynced.short':'已全部同步','sync.waiting':'{n} 条等待上传','sync.waiting.short':'{n} 条待上传','sync.syncing':'正在同步…',
 'sync.status':'同步状态','sync.status.short':'状态','sync.now':'立即同步','sync.refresh':'刷新记录','sync.refreshed':'记录已刷新。',
 'sync.helpReady':'可以离线记录。重新打开此页面即可继续上传；请保留浏览器数据。','sync.helpPrepare':'请先联网打开一次以准备离线使用。地图需要网络；GPS 和照片可离线记录。','sync.helpSignIn':'{n} 条已保存记录需要原职员账户。请重新登录以继续。',
 'acct.signIn':'使用 Google 登录','acct.signIn.short':'登录','acct.signedIn':'已登录','acct.signedInLabel':'已登录：账户与退出','acct.admin':'管理员','acct.staff':'地方政府职员','acct.mapper':'树木记录员','acct.guest':'和我们一起记录树木','acct.guestHint':'使用 Google 登录即可记录树木。任何人无需登录即可报告问题。','acct.signedInHint':'已登录','acct.box':'账户','council.added':'已添加并选择 {name}。点按 Assign responsible council 以保存。',
 'mine.signIn':'使用 Google 登录以查看你种的树。','plant.signIn':'使用 Google 登录以认领你种的树。',
 'update.ready':'FindMyTree 有新版本可用。','update.refresh':'刷新','update.dismiss':'关闭更新提示','close':'关闭',
 'manage.title':'管理','manage.intro':'你的地方政府和管理员工作。',
 'help.title':'帮助','help.intro':'FindMyTree 是一份共享的树木地图。任何人都可以查看树木和报告问题。使用 Google 登录后可以添加树木并更新记录。',
 'help.feedback':'发送反馈','help.feedbackIntro':'有不清楚或无法使用的地方？告诉我们。','help.about':'关于与隐私',
 'help.sections':[
  ['查找树木','打开<b>树木</b>。可按树名、道路、城镇或编号搜索，也可按地区和状况筛选。点按仪表板卡片可列出相应的树。点按<b>使用我的位置</b>查看附近的树。在手机上，沿地图左右边缘滑动可滚动页面；在中间滑动则移动地图。'],
  ['报告树木问题','点按<b>报告</b>，或在树木页面点按 <b>Report a problem</b>。无需登录。填写地点、问题，如可以请附上照片。负责该树的地方政府或 FindMyTree 管理员会处理。如果树木构成即时危险，请拨打 999 或联系地方政府。'],
  ['登记树木','使用 Google 登录，站在树旁点按<b>登记</b>。应用会找到你的位置并填写地址。选择树木状况，并拍下树木及周围环境。其他内容可选填。'],
  ['种树并获得证书','种好树后，在树旁点按<b>种树</b>。为树取个昵称，填写证书上的姓名和种植日期。需要照片和精度在 30 米内的手机 GPS。地方政府或管理员确认后，你的电子证书会出现在<b>我的树</b>中。只有你能看到。'],
  ['看着你的树成长','打开<b>我的树</b>并点按你的树。<b>成长时间线</b>显示种植、每次检查和树龄，照片并排对比。每年添加一两次观察，并在同一位置拍照。'],
  ['没有信号？','没有网络时也可以登记树木、添加观察和报告问题。它们会保存在手机里，恢复联网后自动上传。顶部的状态栏显示等待上传的内容。在显示<b>已全部同步</b>之前，请不要清除浏览器数据。'],
  ['地方政府职员和管理员','<b>管理</b>里有你的工作：<b>报告收件箱</b>（先标记为 Acknowledged，再标记为 Resolved）、<b>待核实的种植</b>，管理员还有<b>职员审批</b>。在电脑上，这些位于侧边菜单。'],
  ['设置','选择语言、浅色或深色模式，以及更大的字号。设置保存在此设备上。']],
 'about.sections':[
  ['这是试点项目','功能可能会改变，测试记录可能会被删除。如树木构成即时危险，请拨打 999 或联系地方政府。'],
  ['这是什么','一份马来西亚的共享树木地图。任何人都可以报告树木问题。使用 Google 登录的人可以记录树木并添加观察。加入的地方政府负责自己的树木和报告；其他报告由 FindMyTree 管理员处理。'],
  ['哪些是公开的','树木记录（位置、地址、品种、状况和照片）以及社区观察。每棵树还会显示报告摘要：问题、日期、状态和处理方。'],
  ['种植','如果你认领自己种的树，你的姓名和证书只有你本人和 FindMyTree 管理员（以及审核申请的地方政府）可以看到。其他人只看到树的昵称和“由社区成员种植”。'],
  ['保存期限','被管理员隐藏的记录在 30 天后删除。已解决报告的照片和描述在 90 天后移除。反馈在一年后删除。'],
  ['哪些保持私密','报告描述和照片（只有负责的地方政府和 FindMyTree 管理员可见）、地方政府检查记录、你发送的反馈，以及你的 Google 姓名和电子邮件。你的姓名和电子邮件不会显示在你添加的记录上。'],
  ['位置与地图','只有在你点按“使用我的位置”或开始登记树木时才会使用手机位置。为了建议地址，图钉的坐标会发送到 OpenStreetMap 的 Nominatim 服务。地图图像来自 OpenStreetMap。'],
  ['防垃圾信息检查','如果你未登录就发送报告或反馈，Cloudflare Turnstile 可能会快速检查你是否为真人。它会看到你的设备和网络连接信息，但看不到你写的内容。你的网络地址仅以单向指纹形式保存，用于每小时限额，并在一天后删除。'],
  ['照片','拍摄树木及其周围环境。避免拍到人、面孔、车牌和住宅内部。'],
  ['保存在此设备上','没有网络时保存的记录会留在此浏览器中，直到上传。在显示“已全部同步”之前，请不要清除浏览器数据。']],
 'push.ask':'有新报告时在此手机上收到提醒。','push.askIphone':'要在此 iPhone 上收到提醒，请将 FindMyTree 添加到主屏幕：共享 → 添加到主屏幕。','push.later':'以后再说','push.title':'通知','push.on':'此设备已开启通知。','push.off':'此设备已关闭通知。','push.turnOn':'开启通知','push.turnOff':'关闭通知','push.done':'此设备已开启通知。','push.stopped':'此设备已关闭通知。','push.blocked':'FindMyTree 的通知已被阻止。请在浏览器或手机设置中允许，然后回到这里。','push.iphone':'在 iPhone 上，需要先将 FindMyTree 添加到主屏幕（iOS 16.4 或更高版本）：点按“共享”→“添加到主屏幕”，从主屏幕打开 FindMyTree，然后在这里开启。','push.unsupported':'此浏览器无法显示通知。请使用 Chrome、Edge 或 Firefox。','push.admin':'有未分配地方政府的新报告或新反馈时，你会收到提醒。','push.staff':'有报告分配给你的地方政府时，你会收到提醒。','push.failed':'无法开启通知。请检查网络连接后重试。','push.missing':'该报告已不在你的收件箱中。','set.title':'设置','set.language':'语言','set.theme':'外观','set.light':'浅色','set.dark':'深色','set.auto':'跟随手机','set.size':'字号','set.normal':'标准','set.large':'大','set.xl':'特大','set.saved':'已保存在此设备上。',
 'set.partial':'部分页面（表格、树木详情和职员工具）仍为英文，翻译正在进行中。',
 'fb.title':'发送反馈','fb.hint':'告诉我们哪些好用、哪些令人困惑或出了什么问题。只有 FindMyTree 管理员会阅读。','fb.message':'你的反馈','fb.placeholder':'你想做什么？发生了什么？','fb.contact':'电话或电子邮件（可选，如需回复）','fb.send':'发送反馈','fb.signedIn':'你已登录，因此 FindMyTree 团队知道是谁发送的，并可以回复到你的 Google 邮箱。','fb.offline':'发送反馈需要网络。请联网后再试。','fb.thanks':'谢谢，你的反馈已发送。'
},
ta:{
 'mine.badge.ok':'உங்கள் நடவுகள் அனைத்தும் ஏற்கப்பட்டு நலமாக உள்ளன','mine.badge.wait':'ஏற்புக்காகக் காத்திருக்கிறது, அல்லது ஒரு மரம் கண்காணிப்பில் உள்ளது','mine.badge.act':'ஒரு நடவைச் சரிபார்க்க முடியவில்லை, அல்லது ஒரு மரத்துக்குக் கவனம் தேவை','nav.trees':'மரங்களைத் தேடு','nav.trees.short':'மரங்கள்','nav.reports':'புகார் பெட்டி','nav.reports.short':'புகார்கள்','nav.mine':'என் மரங்கள்','nav.mine.short':'என் மரங்கள்',
 'nav.verify':'சரிபார்க்க வேண்டிய நடவுகள்','nav.verify.short':'சரிபார்','nav.staff':'பணியாளர் ஒப்புதல்கள்','nav.staff.short':'பணியாளர்','nav.feedback':'கருத்துகள்','nav.feedback.short':'கருத்து','nav.manage':'நிர்வாகம்','nav.help':'உதவி','nav.settings':'அமைப்புகள்',
 'brand.tag':'வளரும் உயிர்ப் பதிவு','side.workspace':'சமூக & உள்ளாட்சி மர வரைபடம்','side.noteTitle':'உங்கள் மரங்களை அறிவதே சிறந்த பராமரிப்பின் தொடக்கம்.','side.noteText':'ஒரே பகிர்ந்த பதிவு. முதல் நடவு முதல் அடுத்த ஆய்வு வரை.','side.pilot':'முன்னோட்டப் பணியிடம் · மலேசியா',
 'head.eyebrow':'நமது நகர்க் காடு','head.title':'ஒவ்வொரு மரமும் ஒரு உயிர்ப் பதிவு.','head.sub':'உங்கள் சமூகங்களில் உள்ள மரங்களைக் கண்டறிந்து, பதிவுசெய்து, பராமரியுங்கள்.',
 'act.report':'பிரச்சினையைத் தெரிவி','act.report.short':'தெரிவி','act.plant':'மரம் நடு','act.plant.short':'நடு','act.register':'மரத்தைப் பதிவுசெய்','act.register.short':'பதிவு',
 'stat.total':'பதிவான மரங்கள்','stat.total.short':'மரங்கள்','stat.healthy':'நலமானவை','stat.attention':'கவனம் தேவை','stat.attention.short':'கவனம்','stat.districts':'உள்ளடங்கிய மாவட்டங்கள்','stat.districts.short':'மாவட்டங்கள்',
 'stat.totalNote':'ஒன்றாகப் பட்டியலை உருவாக்குவோம்','stat.hidden':'+{n} பொதுமக்களுக்கு மறைக்கப்பட்டது','stat.healthyNote':'நன்றாக வளர்கிறது','stat.attentionNote':'பின்தொடர்தல் பரிந்துரைக்கப்படுகிறது','stat.districtsNote':'உள்ளூர் மரங்களின் இணைந்த பார்வை','stat.show':'இந்த மரங்களைக் காட்டு',
 'count.tree':'{n} மரம்','count.trees':'{n} மரங்கள்','count.report':'{n} புகார்','count.reports':'{n} புகார்கள்','count.claim':'{n} கோரிக்கை','count.claims':'{n} கோரிக்கைகள்',
 'search':'மரப் பெயர், சாலை, நகரம் அல்லது ID மூலம் தேடு…','search.short':'மரங்களைத் தேடு…','search.label':'மரங்களைத் தேடு','filter.district':'அனைத்து மாவட்டங்கள்','filter.condition':'அனைத்து நிலைகள்','filter.districtLabel':'மாவட்டத்தால் வடிகட்டு','filter.conditionLabel':'நிலையால் வடிகட்டு',
 'cond.Healthy':'நலம்','cond.Monitor':'கண்காணி','cond.Needs attention':'கவனம் தேவை','cond.attention':'கண்காணி அல்லது கவனம் தேவை','cond.Dead / removed':'இறந்தது / அகற்றப்பட்டது',
 'locate':'◎ என் இருப்பிடம்','locate.hint':'உங்கள் அருகிலுள்ள மரங்களைக் கண்டறியுங்கள். நீங்கள் கேட்கும்போது மட்டுமே இருப்பிடம் பயன்படுத்தப்படும். மாவட்டத் தேடல்: OpenStreetMap.','map.fallback':'வரைபடம் கிடைக்கவில்லையா? ஆயத்தொலைவுகள் மற்றும் சாலைப் பெயருடன் பதிவுசெய்யலாம்.','map.photos':'GPS பகுதியைக் கண்டறியும். புகைப்படம் மரத்தை உறுதிப்படுத்தும்.',
 'foot.tagline':'நமது நகர்க் காட்டைப் பராமரிப்பவர்களுக்காக உருவாக்கப்பட்டது. குறிச்சீட்டுகள் தேவையில்லை.','version':'பதிப்பு {v}',
 'sync.online':'இணையத்தில்','sync.offline':'இணையம் இல்லை','sync.allSynced':'சேமித்த பதிவுகள் அனைத்தும் ஒத்திசைக்கப்பட்டன','sync.allSynced.short':'அனைத்தும் ஒத்திசைந்தது','sync.waiting':'{n} பதிவேற்றக் காத்திருக்கின்றன','sync.waiting.short':'{n} காத்திருக்கின்றன','sync.syncing':'ஒத்திசைக்கிறது…',
 'sync.status':'ஒத்திசைவு நிலை','sync.status.short':'நிலை','sync.now':'இப்போது ஒத்திசை','sync.refresh':'பதிவுகளைப் புதுப்பி','sync.refreshed':'பதிவுகள் புதுப்பிக்கப்பட்டன.',
 'sync.helpReady':'இணையமின்றிப் பதிவுசெய்யத் தயார். பதிவேற்றம் தொடர இப்பக்கத்தை மீண்டும் திறக்கவும்; உலாவித் தரவை நீக்க வேண்டாம்.','sync.helpPrepare':'இணையமின்றிப் பயன்படுத்தத் தயாராக, ஒருமுறை இணையத்தில் திறக்கவும். வரைபடத்திற்கு இணையம் தேவை; GPS மற்றும் புகைப்படங்களை இணையமின்றிப் பதியலாம்.','sync.helpSignIn':'{n} சேமித்த பதிவுகளுக்கு அசல் பணியாளர் கணக்கு தேவை. தொடர மீண்டும் உள்நுழையவும்.',
 'acct.signIn':'Google மூலம் உள்நுழை','acct.signIn.short':'உள்நுழை','acct.signedIn':'உள்நுழைந்துள்ளீர்','acct.signedInLabel':'உள்நுழைந்துள்ளீர்: கணக்கு மற்றும் வெளியேறு','acct.admin':'நிர்வாகி','acct.staff':'உள்ளாட்சிப் பணியாளர்','acct.mapper':'மர வரைபடர்','acct.guest':'எங்களுடன் மரங்களைப் பதியுங்கள்','acct.guestHint':'மரங்களைப் பதிய Google மூலம் உள்நுழையவும். உள்நுழையாமலேயே யாரும் பிரச்சினையைத் தெரிவிக்கலாம்.','acct.signedInHint':'உள்நுழைந்துள்ளீர்','acct.box':'கணக்கு','council.added':'{name} சேர்க்கப்பட்டுத் தேர்ந்தெடுக்கப்பட்டது. சேமிக்க Assign responsible council என்பதைத் தட்டவும்.',
 'mine.signIn':'நீங்கள் நட்ட மரங்களைப் பார்க்க Google மூலம் உள்நுழையவும்.','plant.signIn':'நீங்கள் நட்ட மரத்தைக் கோர Google மூலம் உள்நுழையவும்.',
 'update.ready':'FindMyTree-இன் புதிய பதிப்பு தயார்.','update.refresh':'புதுப்பி','update.dismiss':'புதுப்பிப்பு அறிவிப்பை மூடு','close':'மூடு',
 'manage.title':'நிர்வாகம்','manage.intro':'உங்கள் உள்ளாட்சி மற்றும் நிர்வாகப் பணிகள்.',
 'help.title':'உதவி','help.intro':'FindMyTree என்பது பகிர்ந்த மர வரைபடம். யாரும் மரங்களைப் பார்க்கவும் பிரச்சினைகளைத் தெரிவிக்கவும் முடியும். மரங்களைச் சேர்த்து அவற்றின் பதிவுகளைப் புதுப்பிக்க Google மூலம் உள்நுழையவும்.',
 'help.feedback':'கருத்தை அனுப்பு','help.feedbackIntro':'ஏதாவது குழப்பமாக உள்ளதா அல்லது வேலை செய்யவில்லையா? எங்களிடம் சொல்லுங்கள்.','help.about':'அறிமுகம் & தனியுரிமை',
 'help.sections':[
  ['மரத்தைக் கண்டறிதல்','<b>மரங்கள்</b> பகுதியைத் திறக்கவும். மரப் பெயர், சாலை, நகரம் அல்லது ID மூலம் தேடலாம்; மாவட்டம், நிலை மூலம் வடிகட்டலாம். அந்த மரங்களைப் பட்டியலிட முகப்பு அட்டையைத் தட்டவும். அருகிலுள்ள மரங்களைக் காண <b>என் இருப்பிடம்</b> என்பதைத் தட்டவும். கைபேசியில், பக்கத்தை உருட்ட வரைபடத்தின் இடது அல்லது வலது ஓரத்தில் தேய்க்கவும்; வரைபடத்தை நகர்த்த நடுவில் தேய்க்கவும்.'],
  ['மரப் பிரச்சினையைத் தெரிவித்தல்','<b>தெரிவி</b> என்பதைத் தட்டவும், அல்லது மரத்தின் பக்கத்தில் <b>Report a problem</b> என்பதைத் தட்டவும். உள்நுழையத் தேவையில்லை. இடம், பிரச்சினை, முடிந்தால் புகைப்படத்தைச் சேர்க்கவும். அந்த மரத்தைப் பராமரிக்கும் உள்ளாட்சி அல்லது FindMyTree நிர்வாகி அதைக் கையாள்வார். மரம் உடனடி ஆபத்தாக இருந்தால், 999 அல்லது உங்கள் உள்ளாட்சியை அழைக்கவும்.'],
  ['மரத்தைப் பதிவுசெய்தல்','Google மூலம் உள்நுழைந்து, மரத்தின் அருகில் நின்று <b>பதிவு</b> என்பதைத் தட்டவும். செயலி உங்கள் இருப்பிடத்தைக் கண்டறிந்து முகவரியை நிரப்பும். மரத்தின் நிலையைத் தேர்ந்தெடுத்து, மரத்தையும் சுற்றுப்புறத்தையும் புகைப்படம் எடுக்கவும். மற்றவை விருப்பத்தேர்வு.'],
  ['மரம் நட்டுச் சான்றிதழ் பெறுதல்','நட்ட பிறகு, மரத்தின் அருகில் <b>நடு</b> என்பதைத் தட்டவும். மரத்திற்கு ஒரு செல்லப் பெயர், சான்றிதழுக்கான உங்கள் பெயர், நட்ட தேதி ஆகியவற்றைக் கொடுக்கவும். புகைப்படமும் 30 மீ துல்லியமான கைபேசி GPS-உம் தேவை. உள்ளாட்சி அல்லது நிர்வாகி ஏற்றுக்கொண்டதும், உங்கள் மின்னணுச் சான்றிதழ் <b>என் மரங்கள்</b> பகுதியில் தோன்றும். அதை நீங்கள் மட்டுமே பார்க்க முடியும்.'],
  ['உங்கள் மரத்தின் வளர்ச்சியைப் பின்தொடர்தல்','<b>என் மரங்கள்</b> பகுதியைத் திறந்து உங்கள் மரத்தைத் தட்டவும். அதன் <b>வளர்ச்சிக் காலவரிசை</b> நடவு, ஒவ்வொரு ஆய்வு, மரத்தின் வயது ஆகியவற்றைப் புகைப்படங்களுடன் காட்டும். ஆண்டுக்கு ஒன்றிரண்டு முறை ஒரே இடத்திலிருந்து புகைப்படம் எடுத்து அவதானிப்பைச் சேர்க்கவும்.'],
  ['இணைய சமிக்ஞை இல்லையா?','இணையம் இல்லாமலேயே மரங்களைப் பதியலாம், அவதானிப்புகளைச் சேர்க்கலாம், பிரச்சினைகளைத் தெரிவிக்கலாம். அவை கைபேசியில் சேமிக்கப்பட்டு, இணையம் வந்ததும் பதிவேற்றப்படும். மேலே உள்ள பட்டை காத்திருப்பவற்றைக் காட்டும். <b>அனைத்தும் ஒத்திசைந்தது</b> என்று தோன்றும் வரை உலாவித் தரவை நீக்க வேண்டாம்.'],
  ['உள்ளாட்சிப் பணியாளர்கள் மற்றும் நிர்வாகிகளுக்கு','<b>நிர்வாகம்</b> பகுதியில் உங்கள் பணிகள் உள்ளன: <b>புகார் பெட்டி</b> (புகார்களை Acknowledged, பின்னர் Resolved எனக் குறிக்கவும்), <b>சரிபார்க்க வேண்டிய நடவுகள்</b>, நிர்வாகிகளுக்கு <b>பணியாளர் ஒப்புதல்கள்</b>. கணினியில் இவை பக்க மெனுவில் இருக்கும்.'],
  ['அமைப்புகள்','மொழி, வெளிர் அல்லது இருண்ட பயன்முறை, பெரிய எழுத்தளவு ஆகியவற்றைத் தேர்ந்தெடுக்கவும். அமைப்புகள் இந்தச் சாதனத்தில் சேமிக்கப்படும்.']],
 'about.sections':[
  ['இது ஒரு முன்னோட்டத் திட்டம்','அம்சங்கள் மாறலாம், சோதனைப் பதிவுகள் நீக்கப்படலாம். மரத்தால் உடனடி ஆபத்து இருந்தால், 999 அல்லது உங்கள் உள்ளாட்சியை அழைக்கவும்.'],
  ['இது என்ன','மலேசியாவில் உள்ள மரங்களின் பகிர்ந்த வரைபடம். யாரும் மரப் பிரச்சினையைத் தெரிவிக்கலாம். Google மூலம் உள்நுழைந்த எவரும் மரங்களைப் பதிந்து அவதானிப்புகளைச் சேர்க்கலாம். இணையும் உள்ளாட்சிகள் தங்கள் மரங்களையும் புகார்களையும் கவனிக்கும்; மற்ற புகார்களை FindMyTree நிர்வாகிகள் கையாள்வர்.'],
  ['எவை பொதுவானவை','மரப் பதிவுகள் — இருப்பிடம், முகவரி, இனம், நிலை, புகைப்படங்கள் — மற்றும் சமூக அவதானிப்புகள். ஒவ்வொரு மரமும் அதன் புகார்களின் சுருக்கத்தைக் காட்டும்: பிரச்சினை, தேதி, நிலை, யார் கையாள்கிறார்.'],
  ['நடவுகள்','நீங்கள் நட்ட மரத்தைக் கோரினால், உங்கள் பெயரும் சான்றிதழும் உங்களுக்கும் FindMyTree நிர்வாகிகளுக்கும் (கோரிக்கையைச் சரிபார்க்கும் உள்ளாட்சிக்கும்) மட்டுமே தெரியும். மற்றவர்கள் மரத்தின் செல்லப் பெயரையும் “சமூக உறுப்பினரால் நடப்பட்டது” என்பதையும் மட்டுமே பார்ப்பார்கள்.'],
  ['எவ்வளவு காலம் வைத்திருக்கிறோம்','நிர்வாகி மறைத்த பதிவுகள் 30 நாட்களுக்குப் பிறகு நீக்கப்படும். தீர்க்கப்பட்ட புகார்களின் புகைப்படங்களும் விளக்கங்களும் 90 நாட்களுக்குப் பிறகு அகற்றப்படும். கருத்துகள் ஒரு ஆண்டுக்குப் பிறகு நீக்கப்படும்.'],
  ['எவை தனிப்பட்டவை','புகார் விளக்கங்களும் புகைப்படங்களும் (பொறுப்பான உள்ளாட்சிக்கும் FindMyTree நிர்வாகிகளுக்கும் மட்டும்), உள்ளாட்சி ஆய்வுக் குறிப்புகள், நீங்கள் அனுப்பும் கருத்துகள், உங்கள் Google பெயர் மற்றும் மின்னஞ்சல். நீங்கள் சேர்க்கும் பதிவுகளில் உங்கள் பெயரும் மின்னஞ்சலும் ஒருபோதும் காட்டப்படாது.'],
  ['இருப்பிடம் மற்றும் வரைபடங்கள்','என் இருப்பிடம் என்பதைத் தட்டும்போது அல்லது மரத்தைப் பதியத் தொடங்கும்போது மட்டுமே உங்கள் கைபேசியின் இருப்பிடம் பயன்படுத்தப்படும். முகவரியைப் பரிந்துரைக்க, குறியின் ஆயத்தொலைவுகள் OpenStreetMap-இன் Nominatim சேவைக்கு அனுப்பப்படும். வரைபடப் படங்கள் OpenStreetMap-இலிருந்து வருகின்றன.'],
  ['ஸ்பேம் சரிபார்ப்பு','உள்நுழையாமல் புகார் அல்லது கருத்தை அனுப்பினால், நீங்கள் ஒரு நபர் என்பதை Cloudflare Turnstile விரைவாகச் சரிபார்க்கலாம். அது உங்கள் சாதனம் மற்றும் இணைப்பு விவரங்களைப் பார்க்கும், நீங்கள் எழுதியதை அல்ல. உங்கள் இணைப்பு முகவரி மணிநேர வரம்புகளுக்காக ஒருவழி கைரேகையாக மட்டுமே வைக்கப்பட்டு, ஒரு நாளுக்குப் பிறகு நீக்கப்படும்.'],
  ['புகைப்படங்கள்','மரத்தையும் அதன் சுற்றுப்புறத்தையும் புகைப்படம் எடுக்கவும். மனிதர்கள், முகங்கள், வாகன எண் தகடுகள், வீடுகளின் உட்புறம் ஆகியவற்றைத் தவிர்க்கவும்.'],
  ['இந்தச் சாதனத்தில் சேமிக்கப்பட்டவை','இணையமின்றிச் சேமித்த பதிவுகள் பதிவேற்றப்படும் வரை இந்த உலாவியில் இருக்கும். அனைத்தும் ஒத்திசைந்தது என்று தோன்றும் வரை உலாவித் தரவை நீக்க வேண்டாம்.']],
 'push.ask':'புகார் வரும்போது இந்தத் தொலைபேசியில் எச்சரிக்கை பெறுங்கள்.','push.askIphone':'இந்த iPhone-இல் எச்சரிக்கைகள் பெற, FindMyTree-ஐ முகப்புத் திரையில் சேர்க்கவும்: பகிர் → முகப்புத் திரையில் சேர்.','push.later':'இப்போது வேண்டாம்','push.title':'அறிவிப்புகள்','push.on':'இந்தச் சாதனத்தில் அறிவிப்புகள் இயக்கத்தில் உள்ளன.','push.off':'இந்தச் சாதனத்தில் அறிவிப்புகள் அணைக்கப்பட்டுள்ளன.','push.turnOn':'அறிவிப்புகளை இயக்கு','push.turnOff':'அறிவிப்புகளை அணை','push.done':'இந்தச் சாதனத்தில் அறிவிப்புகள் இயக்கத்தில் உள்ளன.','push.stopped':'இந்தச் சாதனத்தில் அறிவிப்புகள் அணைக்கப்பட்டுள்ளன.','push.blocked':'FindMyTree அறிவிப்புகள் தடுக்கப்பட்டுள்ளன. உலாவி அல்லது கைபேசி அமைப்புகளில் அனுமதித்து, பின்னர் இங்கே திரும்பவும்.','push.iphone':'iPhone-இல், அறிவிப்புகளுக்கு FindMyTree முகப்புத் திரையில் இருக்க வேண்டும் (iOS 16.4 அல்லது அதற்குப் பிந்தையது): பகிர் → முகப்புத் திரையில் சேர் என்பதைத் தட்டி, அங்கிருந்து FindMyTree-ஐத் திறந்து, இங்கே இயக்கவும்.','push.unsupported':'இந்த உலாவியால் அறிவிப்புகளைக் காட்ட முடியாது. Chrome, Edge அல்லது Firefox-ஐ முயலவும்.','push.admin':'உள்ளாட்சி ஒதுக்கப்படாத புதிய புகார்கள் மற்றும் புதிய கருத்துகள் குறித்து உங்களுக்கு அறிவிக்கப்படும்.','push.staff':'உங்கள் உள்ளாட்சிக்கு ஒரு புகார் வந்தால் உங்களுக்கு அறிவிக்கப்படும்.','push.failed':'அறிவிப்புகளை இயக்க முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்.','push.missing':'அந்தப் புகார் இப்போது உங்கள் உள்பெட்டியில் இல்லை.','set.title':'அமைப்புகள்','set.language':'மொழி','set.theme':'தோற்றம்','set.light':'வெளிர்','set.dark':'இருண்ட','set.auto':'கைபேசியைப் போல','set.size':'எழுத்தளவு','set.normal':'இயல்பு','set.large':'பெரியது','set.xl':'மிகப் பெரியது','set.saved':'இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.',
 'set.partial':'சில திரைகள் — படிவங்கள், மர விவரங்கள், பணியாளர் கருவிகள் — மொழிபெயர்ப்பு முடியும் வரை ஆங்கிலத்தில் இருக்கும்.',
 'fb.title':'கருத்தை அனுப்பு','fb.hint':'எது வேலை செய்தது, எது குழப்பமாக இருந்தது, எது தவறாகப் போனது என்று சொல்லுங்கள். FindMyTree நிர்வாகிகள் மட்டுமே இதைப் படிப்பார்கள்.','fb.message':'உங்கள் கருத்து','fb.placeholder':'நீங்கள் என்ன செய்ய முயன்றீர்கள், என்ன நடந்தது?','fb.contact':'தொலைபேசி அல்லது மின்னஞ்சல் (விருப்பம், பதில் வேண்டுமெனில்)','fb.send':'கருத்தை அனுப்பு','fb.signedIn':'நீங்கள் உள்நுழைந்துள்ளதால், இதை யார் அனுப்பினார் என்பது FindMyTree குழுவுக்குத் தெரியும்; உங்கள் Google மின்னஞ்சலுக்குப் பதிலளிக்க முடியும்.','fb.offline':'கருத்தை அனுப்ப இணையம் தேவை. இணையம் வந்ததும் மீண்டும் முயற்சிக்கவும்.','fb.thanks':'நன்றி — உங்கள் கருத்து அனுப்பப்பட்டது.'
}};
const KEY='findmytree-lang';
function guess(){const n=(navigator.languages||[navigator.language||'en']).map(l=>String(l).toLowerCase());for(const l of n){if(l.startsWith('ms')||l.startsWith('id'))return 'ms';if(l.startsWith('zh'))return 'zh';if(l.startsWith('ta'))return 'ta';if(l.startsWith('en'))return 'en';}return 'en';}
let lang=(()=>{try{const v=localStorage.getItem(KEY);if(LANGS[v])return v;}catch{}return guess();})();
function t(key,vars){let v=S[lang][key];if(v===undefined)v=S.en[key];if(v===undefined)return key;if(typeof v==='string'&&vars)v=v.replace(/\{(\w+)\}/g,(m,k)=>vars[k]??m);return v;}
function count(kind,n){return t(`count.${n===1?kind:kind+'s'}`,{n});}
function cond(c){return c?t('cond.'+c)==='cond.'+c?c:t('cond.'+c):c;}
function apply(root=document){
 document.documentElement.lang=LANGS[lang].html;
 root.querySelectorAll('[data-i18n]').forEach(e=>{e.textContent=t(e.dataset.i18n);});
 root.querySelectorAll('[data-i18n-aria]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.i18nAria)));
 root.querySelectorAll('[data-i18n-title]').forEach(e=>e.title=t(e.dataset.i18nTitle));
}
function set(l){if(!LANGS[l])return;lang=l;try{localStorage.setItem(KEY,l);}catch{}apply();if(document.body)translateTree(document.body);dispatchEvent(new CustomEvent('languagechange-app',{detail:l}));}
// ---- Forms, tree pages and messages -------------------------------------
// static/i18n-phrases.js lists each English sentence the app shows with its
// Malay, Chinese and Tamil versions (and patterns for sentences with numbers or
// names). Text is swapped as it appears on screen; the English original is kept
// so switching language (or back to English) is exact. Values sent to the
// database (for example a tree's condition) stay in English.
const COL={ms:0,zh:1,ta:2},orig=new WeakMap(),origAttr=new WeakMap(),ATTRS=['placeholder','aria-label','title','alt'];
function phrase(en){
 const P=window.I18N_PHRASES;if(lang==='en'||!P)return null;
 const m=en.match(/^(\s*)([\s\S]*?)(\s*)$/),core=m[2];if(!core)return null;
 const hit=P.text[core];if(hit&&hit[COL[lang]])return m[1]+hit[COL[lang]]+m[3];
 for(const [re,tr] of P.patterns){const r=core.match(re);if(r&&tr[COL[lang]]){let out=tr[COL[lang]].replace(/\$(\d)/g,(x,i)=>{const v=r[+i]||'';const inner=phrase(v);return inner??v;});return m[1]+out+m[3];}}
 return null;
}
const skipEl=e=>!e||e.closest('[data-i18n],[translate="no"],script,style,textarea,.leaflet-control-attribution,.leaflet-tile-pane');
let busy=false;
function doText(n){if(skipEl(n.parentElement))return;let en=orig.get(n);if(en===undefined||(n.nodeValue!==en&&n.nodeValue!==n._fmt)){en=n.nodeValue;orig.set(n,en);}
 if(n.parentElement.tagName==='OPTION'&&!n.parentElement.hasAttribute('value'))n.parentElement.setAttribute('value',en.trim());
 const tr=lang==='en'?en:(phrase(en)??en);n._fmt=tr;if(n.nodeValue!==tr)n.nodeValue=tr;}
function doAttrs(e){if(skipEl(e))return;let o=origAttr.get(e);if(!o){o={};origAttr.set(e,o);}
 for(const a of ATTRS){if(!e.hasAttribute(a)||(a==='aria-label'&&e.dataset.i18nAria)||(a==='title'&&e.dataset.i18nTitle))continue;const cur=e.getAttribute(a);if(o[a]===undefined||(cur!==o[a]&&cur!==o['_'+a]))o[a]=cur;const tr=lang==='en'?o[a]:(phrase(o[a])??o[a]);o['_'+a]=tr;if(cur!==tr)e.setAttribute(a,tr);}}
function translateTree(root){busy=true;try{
 if(root.nodeType===3){doText(root);return;}if(root.nodeType!==1)return;
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(/[A-Za-z஀-௿一-鿿]/.test(n.nodeValue))doText(n);
 if(root.hasAttribute&&ATTRS.some(a=>root.hasAttribute(a)))doAttrs(root);root.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(doAttrs);
}finally{busy=false;}}
const observer=new MutationObserver(list=>{if(busy)return;for(const m of list){if(m.type==='childList')m.addedNodes.forEach(translateTree);else if(m.type==='characterData')translateTree(m.target);else if(m.type==='attributes')translateTree(m.target);}observer.takeRecords();});
function startObserver(){translateTree(document.body);observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});}
if(document.body)startObserver();else document.addEventListener('DOMContentLoaded',startObserver);
const LOCALES={en:undefined,ms:'ms-MY',zh:'zh-CN',ta:'ta-MY'};
function tr(en){return phrase(en)??en;}
window.I18N={LANGS,t,count,cond,apply,set,tr,translateTree,get lang(){return lang;},get locale(){return LOCALES[lang];}};
apply();
})();
