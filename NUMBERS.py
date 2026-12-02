"""碰数游戏（终端版）

A/B 属玩家1，C/D 属玩家2，开局都是 1。
出一只手去碰对方一只手：自己这只手加上对方的值，对方不变。
正好到 10 就收起这只手，超过 10 减 10；先收起双手的一方赢。
"""

HANDS = ("A", "B", "C", "D")
SIDES = (("A", "B"), ("C", "D"))

state = {"A": 1, "B": 1, "C": 1, "D": 1}
game_running = True


def won(side):
    return all(state[h] == 10 for h in SIDES[side])


def control():
    global game_running
    for h in HANDS:
        if state[h] > 10:
            state[h] -= 10
    if won(0) or won(1):
        game_running = False


def situation():
    print("\t", "玩家1  A:", state["A"], "------------", "B:", state["B"], "\n" * 4,
          "\t", "玩家2  C:", state["C"], "------------", "D:", state["D"])


def take_turn(side):
    mine = SIDES[side]
    theirs = SIDES[1 - side]
    live = [h for h in mine if state[h] != 10]
    if len(live) == 2:
        print("注意输入的大小写！\n")
        hand = input("你要出哪一只手？(%s or %s)" % mine)
    else:
        hand = live[0]
    target = input("请在对方选择一个目标(%s or %s)" % theirs)
    if hand not in mine or target not in theirs:
        print("User_input_error!Try again!")
        take_turn(side)
        return
    before = state[hand]
    state[hand] = state[hand] + state[target]
    control()
    if state[hand] == before:
        print("非法操作，不要再和10相加了")
        take_turn(side)
        return


def game():
    situation()
    side = 0
    while game_running:
        print("现在是玩家%d的回合" % (side + 1))
        take_turn(side)
        if not game_running:
            break
        situation()
        side = 1 - side
    situation()
    print("游戏结束")
    if won(0):
        print("the winner is 玩家1")
    if won(1):
        print("the winner is 玩家2")


if __name__ == "__main__":
    game()