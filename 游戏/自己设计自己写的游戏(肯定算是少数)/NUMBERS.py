
#####我吐了呀，把游戏规则记错了，刚刚开始全写错了##########
##########      别忘了美化缩进与space		#########

#import pygame
import time
'''从上到下的分布，a,b,c,d分别代表玩家的手所代表的值，
	a，b属于玩家1，双方通过加法的运算
	（a，b之间不可以互相计算），到10的手就收起来，
	哪一方的双手都收起来了，哪一方算赢。游戏结束。
					a		    	b

					    	+ 

					c 		    	d

		'''
  
a=1
b=1
c=1#游戏的初始值
d=1
Game_running = True
def control():
	global a
	global b
	global c
	global d 
	global temp
	global Game_running
	if a>10:
		a-=10
	if b>10:
		b-=10
	if c>10:
		c-=10
	if d>10:
		d-=10 
	if a == 10 and b == 10:
		Game_running = False
	if c == 10 and d == 10:
		Game_running = False

def user_worktime_1():
	global a
	global b
	global c
	global d 
	global temp
	global Game_running
	if a!=10 and b!=10:#如果a，b都还没到10
		print("注意输入的大小写！\n")
		user_input_hand_1 = input("你要出哪一只手？(A or B)")
		user_input_target_1 = input("请在对方选择一个目标(C or D)")
		if user_input_hand_1 == "A":
				if user_input_target_1 == "C":
					temp=a
					a=a+c
					control()
					if temp == a :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				elif user_input_target_1 == "D":
					temp=a
					a=a+d
					control()
					if temp == a :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				else:
					print("User_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
					time.sleep(0.5)
					user_worktime_1()
		elif user_input_hand_1 == "B":

				if user_input_target_1 == "C":
					temp=b
					b=b+c
					control()
					if temp == b :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				elif user_input_target_1 == "D":
					temp=b
					b=b+d
					control()
					if temp == b :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				else:
					print("User_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
					time.sleep(0.5)
					user_worktime_1()
		else :
			print("User_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
			time.sleep(0.5)
			user_worktime_1()
	elif a==10 or b==10:#如果a，b有一个是10，一真一假，最后是真的，俩真，早就结束了
		#不用问出啥，直接选择目标        
		user_input_target_1 = input("请在对方选择一个目标(C or D)")
		if b == 10:
				if user_input_target_1 == "C":
					temp=a
					a=a+c
					control()
					if temp == a :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				elif user_input_target_1 == "D":
					temp=a
					a=a+d
					control()
					if temp == a :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				else:
					print("user_input_error!Try again!")
					time.sleep(0.5)
					user_worktime_1()
		elif a == 10:
				if user_input_target_1 == "C":
					temp=b
					b=b+c
					control()
					if temp == b :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				elif user_input_target_1 == "D":
					temp=b
					b=b+d
					control()
					if temp == b :
						print("非法操作，不要再和10相加了")
						user_worktime_1()
				else:
					print("user_input_error!Try again!")
					time.sleep(0.5)
					user_worktime_1()
		else :
			print("编者脑子瓦特了，请联系他，让他把脑子卸载了吧，留着也没用")#（滑稽）
			user_worktime_1()

def user_worktime_2():
	global a
	global b
	global c
	global d 
	global temp
	global Game_running
	if (c!=10 and d!=10):#如果c，d都还没到10
		print("注意输入的大小写！\n")
		user_input_hand_2 = input("你要出哪一只手？(C or D)")
		user_input_target_2 = input("请在对方选择一个目标(A or B)")
		if user_input_hand_2 == "C":
				if user_input_target_2 == "A":
					temp=c
					c=c+a
					control()
					if temp == c:
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				elif user_input_target_2 == "B":
					temp=c
					c=c+b
					control()
					if temp == c:
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				else:
					print("user_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
					time.sleep(0.5)
					user_worktime_2()
		elif user_input_hand_2 == "D":
				if user_input_target_2 == "A":
					temp=d
					d=d+a
					control()
					if temp == d :
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				elif user_input_target_2 == "B":
					temp=d
					d=d+b
					control()
					if temp == d :
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				else:
					print("user_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
					time.sleep(0.5)
					user_worktime_2()
		else :
			print("user_input_error!Try again!")#我不会啊啊啊啊，谁叫你填错了（滑稽）
			time.sleep(0.5)
			user_worktime_2()
	elif c==10 or d==10:#如果c，d有一个是10，一真一假，最后是真的，俩真，早就结束了
		#不用问出啥，直接选择目标        
		user_input_target_2 = input("请在对方选择一个目标(A or B)")
		if d == 10:
				if user_input_target_2 == "A":
					temp=c
					c=c+a
					control()
					if temp == c:
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				elif user_input_target_2 == "B":
					temp=c
					c=c+b
					control()
					if temp == c:
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				else:
					print("user_input_error!Try again!")
					time.sleep(0.5)
					user_worktime_2()
		elif c == 10:
				if user_input_target_2 == "A":
					temp=d
					d=d+a
					control()
					if temp == d :
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				elif user_input_target_2 == "B":
					temp=d
					d=d+b
					control()
					if temp == d :
						print("非法操作，不要再和10相加了")
						user_worktime_2()
				else:
					print("user_input_error!Try again!")
					time.sleep(0.5)
					user_worktime_2()
		else :
			print("编者脑子瓦特了，请联系他，让他把脑子卸载了吧，留着也没用")#不可能发生的（滑稽）
			user_worktime_2()

def game(): 	#游戏主战场，pygame只是图形化游戏进程
	global a
	global b
	global c
	global d 
	global temp
	global Game_running
	situation()
	while (Game_running == True):
		print("现在是玩家1的回合")	#MD why when Game_running = False cannot work?????
		user_worktime_1()		#I had no chioce but to use break
		if a == 10 and b == 10:
			Game_running = False
			break
		situation()
		print("现在是玩家2的回合")
		user_worktime_2()
		if c == 10 and d == 10:
			Game_running = False
			break
		situation()
	situation()
	print("游戏结束")
	if a==10 and b==10:
		print("the winner is 玩家1")
		time.sleep(5)
	if c==10 and d==10:
		print("the winner is 玩家2")
		time.sleep(5)
def situation():    #输出游戏的状态
	global a
	global b
	global c
	global d 
	global temp
	print("\t","玩家1  A:",a,"------------","B:",b,"\n"*4,"\t","玩家2  C:",c,"------------","D:",d) 
	time.sleep(1)

				
game()




'''		

'''

'''



pygame.init()
screen = pygame.display.set_mode((1000,800))
pygame.display.set_caption("hand")


game_over = False
while not game_over:
	event_list = pygame.even.get()
	for event in event:
		if event.type == pygame.QUIT

	pygame.display.flip()





'''
