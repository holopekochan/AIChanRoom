import os, sys
import batch, gen

B = batch.B
J = batch.all_jobs(["gemini", "claude"], [])
want = {"gemini_c_backstand", "gemini_c_walkback", "gemini_c_typeback", "claude_c_typeback"}
J = [j for j in J if j["id"] in want]
good_claude_back = os.path.join(B, "sprites", "claude", "chibi", "stand_back.png")
for j in J:
    if j["id"] == "claude_c_typeback":
        j["ref"] = [good_claude_back] + j["ref"][1:]
        j["prompt"] = j["prompt"].replace("The same chibi character as the first reference",
                                          "The same chibi character as the first reference, which is her correct back view,")
batch.run(J, workers=4)
print("total_usd", gen.load_spend()["total_usd"])
