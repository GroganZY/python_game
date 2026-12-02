import io
import unittest
from contextlib import redirect_stdout
from unittest.mock import patch

import NUMBERS


def reset(**hands):
    NUMBERS.state = {"A": 1, "B": 1, "C": 1, "D": 1}
    NUMBERS.state.update(hands)
    NUMBERS.game_running = True


def run_turn(side, inputs, **hands):
    reset(**hands)
    with patch("builtins.input", side_effect=inputs), redirect_stdout(io.StringIO()) as out:
        NUMBERS.take_turn(side)
    return out.getvalue()


class BumpRules(unittest.TestCase):
    def test_attacker_absorbs_defender_unchanged(self):
        run_turn(0, ["A", "C"], A=2, C=3)
        self.assertEqual(NUMBERS.state, {"A": 5, "B": 1, "C": 3, "D": 1})

    def test_exactly_ten_folds_hand(self):
        run_turn(0, ["A", "C"], A=5, C=5)
        self.assertEqual(NUMBERS.state["A"], 10)
        self.assertFalse(NUMBERS.won(0))
        self.assertTrue(NUMBERS.game_running)

    def test_over_ten_subtracts_ten(self):
        run_turn(0, ["A", "C"], A=8, C=7)
        self.assertEqual(NUMBERS.state["A"], 5)

    def test_both_folded_wins(self):
        run_turn(0, ["B", "C"], A=10, B=5, C=5)
        self.assertTrue(NUMBERS.won(0))
        self.assertFalse(NUMBERS.game_running)

    def test_player2_mirror(self):
        run_turn(1, ["C", "A"], C=2, A=3)
        self.assertEqual(NUMBERS.state, {"A": 3, "B": 1, "C": 5, "D": 1})


class TurnInput(unittest.TestCase):
    def test_single_live_hand_auto_used(self):
        reset(A=10, B=3, C=2)
        with patch("builtins.input", side_effect=["C"]) as mock_input, redirect_stdout(io.StringIO()):
            NUMBERS.take_turn(0)
        self.assertEqual(NUMBERS.state["B"], 5)
        self.assertEqual(mock_input.call_count, 1)

    def test_invalid_hand_reasks_hand_only(self):
        reset()
        with patch("builtins.input", side_effect=["X", "A", "C"]) as mock_input, redirect_stdout(io.StringIO()) as out:
            NUMBERS.take_turn(0)
        self.assertIn("User_input_error", out.getvalue())
        self.assertEqual(mock_input.call_count, 3)
        self.assertEqual(NUMBERS.state["A"], 2)

    def test_bad_target_reasks_target_only(self):
        reset()
        with patch("builtins.input", side_effect=["A", "X", "C"]) as mock_input, redirect_stdout(io.StringIO()) as out:
            NUMBERS.take_turn(0)
        self.assertIn("User_input_error", out.getvalue())
        self.assertEqual(mock_input.call_count, 3)
        self.assertEqual(NUMBERS.state["A"], 2)

    def test_lowercase_accepted(self):
        run_turn(0, ["a", "c"])
        self.assertEqual(NUMBERS.state["A"], 2)

    def test_whitespace_normalized(self):
        run_turn(0, [" a ", " c "])
        self.assertEqual(NUMBERS.state["A"], 2)

    def test_folded_target_rejected_at_prompt(self):
        text = run_turn(0, ["A", "C", "D"], A=5, C=10, D=2)
        self.assertIn("User_input_error", text)
        self.assertEqual(NUMBERS.state["A"], 7)


class FullGame(unittest.TestCase):
    def test_player1_wins_scripted_game(self):
        reset()
        moves = "A C C B A D C B A D C B A D C B A C C B C C B C".split()
        with patch("builtins.input", side_effect=moves), redirect_stdout(io.StringIO()) as out:
            NUMBERS.game()
        text = out.getvalue()
        self.assertIn("the winner is 玩家1", text)
        self.assertEqual(NUMBERS.state["A"], 10)
        self.assertEqual(NUMBERS.state["B"], 10)


class Entry(unittest.TestCase):
    def test_gui_opens_html_not_terminal(self):
        with patch("sys.argv", ["NUMBERS.py", "--gui"]), \
             patch("webbrowser.open") as mock_open, \
             patch("NUMBERS.game") as mock_game:
            NUMBERS.main()
        mock_game.assert_not_called()
        self.assertTrue(mock_open.called)
        uri = mock_open.call_args[0][0]
        self.assertTrue(uri.startswith("file://"))
        self.assertTrue(uri.endswith(".html"))

    def test_default_runs_terminal(self):
        with patch("sys.argv", ["NUMBERS.py"]), patch("NUMBERS.game") as mock_game:
            NUMBERS.main()
        mock_game.assert_called_once()

    def test_camera_routes_to_server_not_terminal(self):
        with patch("sys.argv", ["NUMBERS.py", "--camera"]), \
             patch("NUMBERS.serve_camera") as mock_serve, \
             patch("NUMBERS.game") as mock_game:
            NUMBERS.main()
        mock_serve.assert_called_once()
        mock_game.assert_not_called()

    def test_camera_and_gui_mutually_exclusive(self):
        with patch("sys.argv", ["NUMBERS.py", "--gui", "--camera"]), \
             redirect_stdout(io.StringIO()), patch("sys.stderr", io.StringIO()):
            with self.assertRaises(SystemExit):
                NUMBERS.main()

    def test_serve_camera_opens_localhost_camera_url(self):
        from unittest.mock import MagicMock
        fake = MagicMock()
        fake.server_address = ("127.0.0.1", 8123)
        fake.serve_forever.side_effect = KeyboardInterrupt
        with patch("http.server.ThreadingHTTPServer", return_value=fake) as mock_srv, \
             patch("webbrowser.open") as mock_open, redirect_stdout(io.StringIO()):
            NUMBERS.serve_camera()
        self.assertEqual(mock_srv.call_args[0][0], ("127.0.0.1", 0))
        url = mock_open.call_args[0][0]
        self.assertTrue(url.startswith("http://127.0.0.1:8123/"), url)
        self.assertTrue(url.endswith("?mode=camera"), url)
        fake.server_close.assert_called_once()


if __name__ == "__main__":
    unittest.main()