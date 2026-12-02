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


def ask(prompt, options):
    while True:
        value = input(prompt).strip().upper()
        if value in options:
            return value
        print("User_input_error!Try again!")


def take_turn(side):
    mine = SIDES[side]
    theirs = SIDES[1 - side]
    live_mine = [h for h in mine if state[h] != 10]
    live_theirs = [h for h in theirs if state[h] != 10]
    if len(live_mine) == 1:
        hand = live_mine[0]
    else:
        hand = ask("你要出哪一只手？(%s or %s)" % mine, live_mine)
    target = ask("请在对方选择一个目标(%s or %s)" % theirs, live_theirs)
    state[hand] = state[hand] + state[target]
    control()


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


def serve_camera():
    import pathlib
    import webbrowser
    from functools import partial
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    from urllib.parse import quote

    root = pathlib.Path(__file__).resolve().parent
    html = root / "碰数.html"
    if not html.exists():
        raise SystemExit("找不到 碰数.html，请确认它与 NUMBERS.py 在同一目录")

    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    SimpleHTTPRequestHandler.extensions_map.update({
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".task": "application/octet-stream",
    })
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    url = "http://127.0.0.1:%d/%s?mode=camera" % (port, quote("碰数.html"))
    print("摄像头对战已启动：%s" % url)
    print("在浏览器里点「开启摄像头」即可游玩；按 Ctrl+C 退出并关闭本地服务。")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已退出摄像头对战。")
    finally:
        server.server_close()


def main():
    import argparse
    parser = argparse.ArgumentParser(description="碰数游戏")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--gui", action="store_true", help="打开图形界面（碰数.html）")
    group.add_argument("--camera", action="store_true", help="启动摄像头对战（本地服务 + 浏览器）")
    args = parser.parse_args()
    if args.camera:
        serve_camera()
    elif args.gui:
        import pathlib
        import webbrowser
        html = pathlib.Path(__file__).resolve().with_name("碰数.html")
        if not html.exists():
            raise SystemExit("找不到 碰数.html，请确认它与 NUMBERS.py 在同一目录")
        webbrowser.open(html.as_uri())
    else:
        game()


if __name__ == "__main__":
    main()