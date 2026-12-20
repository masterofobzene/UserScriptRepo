### USE CASE:
--------------
Gives a simpler and easier UI by loading and showing all thumbnails like a booru style page so you don't have to
pick a gallery, see if the images are what you like, closing and opening another. This simply paginates all into one
infinite scroll page. It replaces the "User gallery hider" userscript, so you can hide trash and block users. 
You can even manually *import the blacklist from "User gallery hider"* so you keep your blacklist after migrating.

### USAGE:
---------------
Click on the "⚡ Booru Mode" button.

⚠ If you find that clicking an image/gif shows a different one, **its a site-side known issue!**


1.2:  Major overhaul, save the last page loaded (save sessions), load them, stop load/resume, fixed duplicate galleries loaded.

1.3: Added a "copy gallery link" button for each gallery for downloading using gallery-dl or any other downloader.

1.4: fixed a major bug that only loaded the first page of each gallery instead of the full gallery.

1.5: workarounds for when the user suddenly gets "End" prematurely because of server side 504 errors. Now it should retry to fetch
galleries after 10s and keep doing so until "live" again.

1.6: Added a new button: hide temporarily. This new button hides the gallery when you press it but doesn't block the user that uploaded it nor does permanent changes. Useful when you find one of those _huge_ galleries that you are not interested in, but blocking the user is not necessary.

1.7: New status messages to know what is happening and some fixes in the way the script loads the images.

1.8: Now displays the image/gif dimensions with color codes too (big green, yellow medium, red small)

1.9: Fixed galleries not loading after some time.

2.0: New filter by size function.

⭐2.2: Fixed imagefap incorrect thumbnails bug on the local side (that is *you* when running this script). You should now
get what you clicked instead of a random image. Also, added some memory management now, when the images are not in the 
viewport anymore for 60 seconds the browser will liberate the ram they occupied: before in a long session (~1hs) you 
could go up to 4GB of ram use, now it goes down to 1GB (~960 MB). ℹ You will now have a new tick besides the BOORU MODE
, called "Corrected source thumbnails" (will probably change it later) if you tick it, it will load the direct images as
thumbnails effectively bypassing the thumbnails problem but you system will be having to do some little extra work on your 
side to accomplish this (worth in my opinion). I also left the "normal" mode for those that still want to use it or cannot
use the new fix due to very low hardware.



### WHY?:
---------------
With so many random content galleries, you don't know exactly whats inside by just looking at the first 4 preview
images that the site shows. This userscript presents all galleries contents (except the ones manually blacklisted) in a "booru"
style page, so you don't have to open each gallery nor miss content.

---------------
[INSTALL LINK](https://github.com/masterofobzene/UserScriptRepo/raw/main/NSFW/ImageFap_Gallery_Board.user.js
)
You must have violentmonkey installed for this to work.




